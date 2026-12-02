import {
  BadRequestException,
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Pool } from 'pg';

export interface ScheduledMeeting {
  id: string;
  title: string;
  date: string;
  time: string;
  createdAt: number;
  startsAt?: string;
}

@Injectable()
export class StorageService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(StorageService.name);
  private pool?: Pool;
  private sqlite?: DatabaseSync;

  async onModuleInit() {
    if (process.env.DATABASE_URL) {
      const connection = new URL(process.env.DATABASE_URL);
      const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n');
      if (ca) {
        for (const option of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey'])
          connection.searchParams.delete(option);
      }
      this.pool = new Pool({
        connectionString: connection.toString(),
        ssl: ca ? { ca, rejectUnauthorized: true } : undefined,
        max: 5,
        connectionTimeoutMillis: 10000,
        query_timeout: 10000,
      });
      this.pool.on('error', () =>
        this.logger.error(
          'An idle database connection failed. The pool will reconnect.',
        ),
      );
      await this.pool.query(
        'CREATE TABLE IF NOT EXISTS public.syncflow_records (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id)); ALTER TABLE public.syncflow_records ENABLE ROW LEVEL SECURITY',
      );
    } else {
      if (process.env.NODE_ENV === 'production' && !process.env.SQLITE_PATH)
        this.logger.warn(
          'Using local SQLite. On an ephemeral filesystem, meetings and boards can be lost when the instance is replaced. Set DATABASE_URL or use SQLITE_PATH on a persistent disk for durable storage.',
        );
      const path = resolve(process.env.SQLITE_PATH || 'data/syncflow.sqlite');
      mkdirSync(dirname(path), { recursive: true });
      this.sqlite = new DatabaseSync(path);
      this.sqlite.exec(
        'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS syncflow_records (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id))',
      );
    }
  }

  async read<T>(kind: string, id: string): Promise<T | null> {
    const row = this.pool
      ? (
          await this.pool.query(
            'SELECT data FROM syncflow_records WHERE kind=$1 AND id=$2',
            [kind, id],
          )
        ).rows[0]
      : this.sqlite!.prepare(
          'SELECT data FROM syncflow_records WHERE kind=? AND id=?',
        ).get(kind, id);
    return row ? (JSON.parse(row.data as string) as T) : null;
  }

  async listMeetings(): Promise<ScheduledMeeting[]> {
    const rows = this.pool
      ? (
          await this.pool.query(
            "SELECT data FROM syncflow_records WHERE kind='meeting'",
          )
        ).rows
      : this.sqlite!.prepare(
          "SELECT data FROM syncflow_records WHERE kind='meeting'",
        ).all();
    return rows
      .map((row) => JSON.parse(row.data as string) as ScheduledMeeting)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  async write(
    kind: string,
    id: string,
    value: unknown,
    preserveExisting = false,
  ) {
    const data = JSON.stringify(value);
    const conflict = preserveExisting
      ? 'DO NOTHING'
      : 'DO UPDATE SET data=excluded.data';
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO syncflow_records(kind,id,data) VALUES($1,$2,$3) ON CONFLICT(kind,id) ${conflict}`,
        [kind, id, data],
      );
    } else {
      this.sqlite!.prepare(
        `INSERT INTO syncflow_records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) ${conflict}`,
      ).run(kind, id, data);
    }
  }

  async list<T>(kind: string): Promise<T[]> {
    const rows = this.pool
      ? (
          await this.pool.query(
            'SELECT data FROM syncflow_records WHERE kind=$1',
            [kind],
          )
        ).rows
      : this.sqlite!.prepare(
          'SELECT data FROM syncflow_records WHERE kind=?',
        ).all(kind);
    return rows.map((row) => JSON.parse(row.data as string) as T);
  }

  // Compare-and-swap keeps membership/profile changes safe across backend instances.
  async update<T>(
    kind: string,
    id: string,
    change: (value: T) => T,
  ): Promise<T> {
    for (let attempt = 0; attempt < 12; attempt++) {
      const row = this.pool
        ? (
            await this.pool.query(
              'SELECT data FROM syncflow_records WHERE kind=$1 AND id=$2',
              [kind, id],
            )
          ).rows[0]
        : this.sqlite!.prepare(
            'SELECT data FROM syncflow_records WHERE kind=? AND id=?',
          ).get(kind, id);
      if (!row) throw new BadRequestException('Record no longer exists');
      const before = row.data as string;
      const value = change(JSON.parse(before) as T);
      const after = JSON.stringify(value);
      const changed = this.pool
        ? (
            await this.pool.query(
              'UPDATE syncflow_records SET data=$1 WHERE kind=$2 AND id=$3 AND data=$4',
              [after, kind, id, before],
            )
          ).rowCount === 1
        : this.sqlite!.prepare(
            'UPDATE syncflow_records SET data=? WHERE kind=? AND id=? AND data=?',
          ).run(after, kind, id, before).changes === 1;
      if (changed) return value;
    }
    throw new BadRequestException(
      'Another update is in progress. Please retry.',
    );
  }

  async take<T>(kind: string, id: string): Promise<T | null> {
    const row = this.pool
      ? (
          await this.pool.query(
            'DELETE FROM syncflow_records WHERE kind=$1 AND id=$2 RETURNING data',
            [kind, id],
          )
        ).rows[0]
      : this.sqlite!.prepare(
          'DELETE FROM syncflow_records WHERE kind=? AND id=? RETURNING data',
        ).get(kind, id);
    return row ? (JSON.parse(row.data as string) as T) : null;
  }

  async insert(kind: string, id: string, value: unknown): Promise<boolean> {
    const data = JSON.stringify(value);
    if (this.pool) {
      const result = await this.pool.query(
        'INSERT INTO syncflow_records(kind,id,data) VALUES($1,$2,$3) ON CONFLICT(kind,id) DO NOTHING',
        [kind, id, data],
      );
      return result.rowCount === 1;
    }
    return (
      this.sqlite!.prepare(
        'INSERT INTO syncflow_records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO NOTHING',
      ).run(kind, id, data).changes === 1
    );
  }

  async remove(kind: string, id: string) {
    if (this.pool)
      await this.pool.query(
        'DELETE FROM syncflow_records WHERE kind=$1 AND id=$2',
        [kind, id],
      );
    else
      this.sqlite!.prepare(
        'DELETE FROM syncflow_records WHERE kind=? AND id=?',
      ).run(kind, id);
  }

  normalizeMeeting(value: ScheduledMeeting) {
    if (
      !value ||
      typeof value.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(value.id) ||
      typeof value.title !== 'string' ||
      !value.title.trim() ||
      value.title.length > 200 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.time) ||
      !Number.isFinite(Date.parse(`${value.date}T${value.time}`)) ||
      new Date(`${value.date}T00:00:00Z`).toISOString().slice(0, 10) !==
        value.date ||
      !Number.isFinite(value.createdAt) ||
      (value.startsAt !== undefined &&
        (typeof value.startsAt !== 'string' ||
          !Number.isFinite(Date.parse(value.startsAt))))
    ) {
      throw new BadRequestException('Invalid meeting details');
    }
    const meeting = {
      id: value.id,
      title: value.title.trim(),
      date: value.date,
      time: value.time,
      createdAt: value.createdAt,
      startsAt: value.startsAt,
    };
    return meeting;
  }

  async saveMeeting(value: ScheduledMeeting) {
    const meeting = this.normalizeMeeting(value);
    await this.write('meeting', meeting.id, meeting, true);
    return meeting;
  }

  async deleteMeeting(id: string) {
    if (this.pool)
      await this.pool.query(
        "DELETE FROM syncflow_records WHERE kind='meeting' AND id=$1",
        [id],
      );
    else
      this.sqlite!.prepare(
        "DELETE FROM syncflow_records WHERE kind='meeting' AND id=?",
      ).run(id);
    return { ok: true };
  }

  async onApplicationShutdown() {
    await this.pool?.end();
    this.sqlite?.close();
  }
}
