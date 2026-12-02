import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { Pool } from 'pg';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppModule } from '../src/app.module.js';

function nextEvent<T = unknown>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`Timed out waiting for ${event}`));
    }, 3000);
    const listener = (value: T) => {
      clearTimeout(timer);
      resolve(value);
    };
    socket.once(event, listener);
  });
}

describe('Collaboration through HTTP and Socket.IO', () => {
  let app: INestApplication;
  let directory: string;
  let url: string;
  const sockets: Socket[] = [];
  let previousPath: string | undefined;
  let previousDatabase: string | undefined;

  async function boot() {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  }

  async function connect() {
    const socket = io(url, { autoConnect: false, transports: ['websocket'] });
    sockets.push(socket);
    const connected = nextEvent(socket, 'connect');
    socket.connect();
    await connected;
    return socket;
  }

  async function joinBoard(socket: Socket, roomId: string) {
    const initialized = nextEvent<{
      elements: { id: string; x: number }[];
      connectors: { id: string }[];
    }>(socket, 'room:init');
    socket.emit('room:join', {
      roomId,
      user: { id: socket.id, name: 'Test', color: '#000000' },
    });
    return initialized;
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'syncflow-test-'));
    previousPath = process.env.SQLITE_PATH;
    previousDatabase = process.env.DATABASE_URL;
    if (process.env.SYNCFLOW_TEST_DATABASE_URL)
      process.env.DATABASE_URL = process.env.SYNCFLOW_TEST_DATABASE_URL;
    else delete process.env.DATABASE_URL;
    process.env.SQLITE_PATH = join(directory, 'test.sqlite');
    await boot();
    if (process.env.SYNCFLOW_TEST_DATABASE_URL) {
      const pool = new Pool({
        connectionString: process.env.SYNCFLOW_TEST_DATABASE_URL,
      });
      await pool.query('DELETE FROM syncflow_records');
      await pool.end();
    }
  });

  afterEach(async () => {
    sockets.splice(0).forEach((socket) => socket.disconnect());
    await app?.close();
    if (previousPath === undefined) delete process.env.SQLITE_PATH;
    else process.env.SQLITE_PATH = previousPath;
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
    await rm(directory, { recursive: true, force: true });
  });

  it('keeps shared meetings after restart and imports the same legacy meeting once', async () => {
    const meeting = {
      id: 'meet-test',
      title: 'Planning',
      date: '2026-12-05',
      time: '12:00',
      startsAt: '2026-12-05T06:30:00.000Z',
      createdAt: 10,
    };
    const signup = await request(app.getHttpServer())
      .post('/auth/signup')
      .send({
        name: 'Owner',
        email: 'owner@example.com',
        password: 'secure-password',
      })
      .expect(201);
    const cookie = (signup.headers['set-cookie'] as unknown as string[])
      .find(
        (value: string) =>
          value.startsWith('syncflow_session=') &&
          !value.startsWith('syncflow_session=;'),
      )!
      .split(';')[0];
    await request(app.getHttpServer())
      .post('/meetings')
      .set('Cookie', cookie)
      .send(meeting)
      .expect(201);
    await request(app.getHttpServer())
      .post('/meetings')
      .set('Cookie', cookie)
      .send(meeting)
      .expect(201);
    await request(app.getHttpServer())
      .post('/meetings')
      .set('Cookie', cookie)
      .send({ ...meeting, title: '' })
      .expect(400);
    await app.close();
    await boot();
    const response = await request(app.getHttpServer())
      .get('/meetings')
      .set('Cookie', cookie)
      .expect(200);
    expect(response.body).toEqual([{ ...meeting, role: 'owner' }]);
    await request(app.getHttpServer())
      .delete('/meetings/meet-test')
      .set('Cookie', cookie)
      .send({})
      .expect(200);
    expect(
      (
        await request(app.getHttpServer())
          .get('/meetings')
          .set('Cookie', cookie)
      ).body,
    ).toEqual([]);
  });

  it('persists board edits and connector deletion while isolating rooms', async () => {
    const a = await connect();
    const b = await connect();
    await joinBoard(a, 'board-a');
    await joinBoard(b, 'board-b');
    const element = {
      id: 'note',
      type: 'note',
      x: 1,
      y: 2,
      content: 'Saved',
      color: '#fff',
    };
    a.emit('element:update', { roomId: 'board-a', element });
    a.emit('element:move', {
      roomId: 'board-a',
      elementId: 'note',
      x: 25,
      y: 30,
    });
    a.emit('connector:create', {
      roomId: 'board-a',
      connector: { id: 'line', fromId: 'note', toId: 'other' },
    });
    // Round trip on the same socket ensures the edits have been received.
    const initialized = await joinBoard(a, 'board-a');
    expect(initialized.elements[0].x).toBe(25);
    expect(initialized.connectors).toHaveLength(1);
    expect((await joinBoard(b, 'board-b')).elements).toEqual([]);
    b.emit('element:update', {
      roomId: 'board-a',
      element: { ...element, id: 'intruder' },
    });
    a.emit('element:delete', { roomId: 'board-a', elementId: 'note' });
    expect((await joinBoard(a, 'board-a')).connectors).toEqual([]);
    a.emit('element:update', {
      roomId: 'board-a',
      element: { ...element, x: 42 },
    });
    await joinBoard(a, 'board-a');
    sockets.splice(0).forEach((socket) => socket.disconnect());
    await app.close();
    await boot();
    expect((await joinBoard(await connect(), 'board-a')).elements).toEqual([
      { ...element, x: 42 },
    ]);
  });

  it('tracks three peers, scopes chat and signaling, and removes peers on leave and disconnect', async () => {
    const a = await connect();
    const b = await connect();
    const c = await connect();
    const outsider = await connect();
    for (const [socket, name] of [
      [a, 'Alice'],
      [b, 'Bob'],
      [c, 'Cara'],
    ] as const) {
      const roster = nextEvent<unknown[]>(socket, 'room:participants');
      socket.emit('join-meet', { roomId: 'call', name });
      await roster;
    }
    const outsiderRoster = nextEvent(outsider, 'room:participants');
    outsider.emit('join-meet', { roomId: 'elsewhere', name: 'Other' });
    await outsiderRoster;
    const roster = nextEvent<unknown[]>(a, 'room:participants');
    a.emit('join-meet', { roomId: 'call', name: 'Alice' });
    expect(await roster).toHaveLength(3);
    const received = nextEvent<{ sender: string; text: string }>(
      b,
      'chat:message',
    );
    const outsideMessages: unknown[] = [];
    outsider.on('chat:message', (message) => outsideMessages.push(message));
    const ack = await a
      .timeout(3000)
      .emitWithAck('chat:message', { text: 'Hello team', sender: 'Spoofed' });
    expect(ack).toEqual({ ok: true });
    expect(await received).toMatchObject({
      sender: 'Alice',
      text: 'Hello team',
    });
    expect(outsideMessages).toEqual([]);
    const blockedSignals: unknown[] = [];
    a.on('signal-offer', (signal) => blockedSignals.push(signal));
    outsider.emit('signal-offer', {
      targetSocketId: a.id,
      offer: { sdp: 'wrong-room' },
    });
    const signal = nextEvent<{ callerId: string }>(b, 'signal-offer');
    a.emit('signal-offer', {
      targetSocketId: b.id,
      offer: { sdp: 'same-room' },
    });
    expect((await signal).callerId).toBe(a.id);
    const left = nextEvent<unknown[]>(a, 'room:participants');
    b.emit('leave-meet');
    expect(await left).toHaveLength(2);
    const disconnected = nextEvent<unknown[]>(a, 'room:participants');
    c.disconnect();
    expect(await disconnected).toHaveLength(1);
    expect(blockedSignals).toEqual([]);
    const noLongerMember = await b
      .timeout(3000)
      .emitWithAck('chat:message', { text: 'After leaving' });
    expect(noLongerMember).toEqual({ ok: false });
  });
});
