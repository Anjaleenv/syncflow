import { Test } from '@nestjs/testing';
import {
  ServiceUnavailableException,
  type INestApplication,
} from '@nestjs/common';
import request from 'supertest';
import { io, type Socket } from 'socket.io-client';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { AppModule } from '../src/app.module.js';
import { MailService } from '../src/mail.service.js';
import { StorageService } from '../src/storage.service.js';
import type { Workspace } from '../src/workspaces.service.js';
import type { User } from '../src/auth.service.js';
import { tokenHash } from '../src/auth.service.js';

function event<T = unknown>(socket: Socket, name: string) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, handler);
      reject(new Error(`Timed out: ${name}`));
    }, 3000);
    const handler = (data: T) => {
      clearTimeout(timer);
      resolve(data);
    };
    socket.once(name, handler);
  });
}
describe('Accounts and private workspaces', () => {
  let app: INestApplication, directory: string, url: string;
  let previousPath: string | undefined, previousDatabase: string | undefined;
  const messages: { to: string; subject: string; text: string }[] = [];
  const sockets: Socket[] = [];
  const send = vi.fn(async (to: string, subject: string, text: string) => {
    messages.push({ to, subject, text });
    return 'email' as const;
  });
  const cookieFrom = (response: { headers: Record<string, unknown> }) =>
    (response.headers['set-cookie'] as string[])
      .find((value: string) => /^syncflow_session=[a-f0-9]/.test(value))!
      .split(';')[0] as string;
  const emailToken = (subject: string, email: string) => {
    const text = messages
      .filter((m) => m.to === email && m.subject.includes(subject))
      .at(-1)!.text;
    return /#token=([a-f0-9]{64})/.exec(text)![1];
  };
  async function signup(email: string, verify = true) {
    const result = await request(app.getHttpServer())
      .post('/auth/signup')
      .send({ name: email.split('@')[0], email, password: 'secure-password' })
      .expect(201);
    if (verify)
      await request(app.getHttpServer())
        .post('/auth/verify')
        .send({ token: emailToken('Verify', email) })
        .expect(201);
    return cookieFrom(result);
  }
  async function create(cookie: string, kind = 'board') {
    const response = await request(app.getHttpServer())
      .post('/workspaces')
      .set('Cookie', cookie)
      .send({ title: 'Planning', kind })
      .expect(201);
    return response.body as Workspace;
  }
  async function connect(cookie?: string) {
    let ticket: string | undefined;
    if (cookie)
      ticket = (
        await request(app.getHttpServer())
          .post('/auth/socket-ticket')
          .set('Cookie', cookie)
          .send({})
          .expect(201)
      ).body.ticket;
    const socket = io(url, {
      autoConnect: false,
      transports: ['websocket'],
      auth: ticket ? { ticket } : {},
    });
    sockets.push(socket);
    const connected = event(socket, 'connect');
    socket.connect();
    await connected;
    return socket;
  }
  async function joinBoard(socket: Socket, roomId: string) {
    const initialized = event<{ elements: { id: string }[]; role: string }>(
      socket,
      'room:init',
    );
    socket.emit('room:join', {
      roomId,
      user: { id: socket.id, name: 'Test', color: '#000' },
    });
    return initialized;
  }
  beforeEach(async () => {
    directory = mkdtempSync(join(tmpdir(), 'syncflow-accounts-'));
    previousPath = process.env.SQLITE_PATH;
    previousDatabase = process.env.DATABASE_URL;
    process.env.SQLITE_PATH = join(directory, 'test.sqlite');
    delete process.env.DATABASE_URL;
    messages.length = 0;
    send.mockClear();
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = fixture.createNestApplication();
    vi.spyOn(app.get(MailService), 'send').mockImplementation(send);
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });
  afterEach(async () => {
    sockets.splice(0).forEach((s) => s.disconnect());
    await app?.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    if (previousPath === undefined) delete process.env.SQLITE_PATH;
    else process.env.SQLITE_PATH = previousPath;
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
    rmSync(directory, { recursive: true, force: true });
  });
  it('isolates dashboard data, protects ownership, and prevents deleted private IDs becoming guest rooms', async () => {
    const owner = await signup('owner@example.com'),
      other = await signup('other@example.com');
    const workspace = await create(owner);
    expect(workspace.guestRole).toBe('none');
    const api = request(app.getHttpServer());
    await api.get('/workspaces').expect(401);
    expect((await api.get('/workspaces').set('Cookie', other)).body).toEqual(
      [],
    );
    await api.get(`/workspaces/${workspace.id}`).expect(403);
    await api
      .patch(`/workspaces/${workspace.id}`)
      .set('Cookie', other)
      .send({ guestRole: 'editor' })
      .expect(403);
    await api
      .delete(`/workspaces/${workspace.id}`)
      .set('Cookie', other)
      .send({})
      .expect(403);
    await api
      .post(`/workspaces/${workspace.id}/visit`)
      .set('Cookie', owner)
      .send({})
      .expect(201);
    expect(
      (await api.get('/workspaces').set('Cookie', owner)).body[0].lastOpened,
    ).toBeGreaterThan(0);
    await api
      .delete(`/workspaces/${workspace.id}`)
      .set('Cookie', owner)
      .send({})
      .expect(200);
    await api.get(`/workspaces/${workspace.id}`).expect(403);
    const guest = await connect();
    const denied = event(guest, 'access:denied');
    guest.emit('room:join', { roomId: workspace.id, user: { name: 'Guest' } });
    await denied;
  });
  it('requires verified invitation recipients, checks identity, consumes once and supports revocation', async () => {
    const owner = await signup('owner@example.com'),
      viewer = await signup('viewer@example.com', false),
      stranger = await signup('stranger@example.com');
    const workspace = await create(owner),
      api = request(app.getHttpServer());
    const invite = (
      await api
        .post(`/workspaces/${workspace.id}/invitations`)
        .set('Cookie', owner)
        .send({ email: 'viewer@example.com', role: 'viewer', sendEmail: true })
        .expect(201)
    ).body;
    const token = new URL(invite.url).hash.slice('#token='.length);
    await api
      .post('/workspaces/accept-invitation')
      .set('Cookie', stranger)
      .send({ token })
      .expect(403);
    await api
      .post('/workspaces/accept-invitation')
      .set('Cookie', viewer)
      .send({ token })
      .expect(403);
    await api
      .post('/auth/verify')
      .send({ token: emailToken('Verify', 'viewer@example.com') })
      .expect(201);
    await api
      .post('/workspaces/accept-invitation')
      .set('Cookie', viewer)
      .send({ token })
      .expect(201);
    await api
      .post('/workspaces/accept-invitation')
      .set('Cookie', viewer)
      .send({ token })
      .expect(400);
    expect(
      (await api.get('/workspaces').set('Cookie', viewer)).body[0].role,
    ).toBe('viewer');
    await api
      .patch(`/workspaces/${workspace.id}/members`)
      .set('Cookie', viewer)
      .send({ email: 'stranger@example.com', role: 'editor' })
      .expect(403);
    const next = (
      await api
        .post(`/workspaces/${workspace.id}/invitations`)
        .set('Cookie', owner)
        .send({ email: 'stranger@example.com', role: 'editor' })
    ).body;
    await api
      .delete(`/workspaces/${workspace.id}/invitations/${next.id}`)
      .set('Cookie', owner)
      .send({})
      .expect(200);
    await api
      .post('/workspaces/accept-invitation')
      .set('Cookie', stranger)
      .send({ token: new URL(next.url).hash.slice(7) })
      .expect(400);
    await api
      .patch(`/workspaces/${workspace.id}/members`)
      .set('Cookie', owner)
      .send({ email: 'viewer@example.com', role: 'remove' })
      .expect(200);
    await api
      .get(`/workspaces/${workspace.id}`)
      .set('Cookie', viewer)
      .expect(403);
  });
  it('enforces viewer permissions on raw socket packets, allows editors and evicts live sessions on role changes', async () => {
    const owner = await signup('owner@example.com'),
      viewer = await signup('viewer@example.com'),
      editor = await signup('editor@example.com');
    const workspace = await create(owner),
      api = request(app.getHttpServer());
    await api
      .patch(`/workspaces/${workspace.id}/members`)
      .set('Cookie', owner)
      .send({ email: 'viewer@example.com', role: 'viewer' });
    await api
      .patch(`/workspaces/${workspace.id}/members`)
      .set('Cookie', owner)
      .send({ email: 'editor@example.com', role: 'editor' });
    const a = await connect(owner),
      b = await connect(viewer),
      c = await connect(editor);
    expect((await joinBoard(a, workspace.id)).role).toBe('owner');
    expect((await joinBoard(b, workspace.id)).role).toBe('viewer');
    await joinBoard(c, workspace.id);
    const denied = event(b, 'access:denied');
    b.emit('element:update', {
      roomId: workspace.id,
      element: {
        id: 'blocked',
        type: 'note',
        x: 1,
        y: 2,
        content: 'No',
        color: '#fff',
      },
    });
    await denied;
    expect((await joinBoard(a, workspace.id)).elements).toEqual([]);
    c.emit('element:update', {
      roomId: workspace.id,
      element: {
        id: 'saved',
        type: 'note',
        x: 1,
        y: 2,
        content: 'Yes',
        color: '#fff',
      },
    });
    expect((await joinBoard(c, workspace.id)).elements[0].id).toBe('saved');
    const disconnected = event(c, 'disconnect');
    await api
      .patch(`/workspaces/${workspace.id}/members`)
      .set('Cookie', owner)
      .send({ email: 'editor@example.com', role: 'viewer' })
      .expect(200);
    await disconnected;
    const demoted = await connect(editor);
    expect((await joinBoard(demoted, workspace.id)).role).toBe('viewer');
  });
  it('supports view-only guest links while blocking private meeting joins', async () => {
    const owner = await signup('owner@example.com'),
      workspace = await create(owner, 'meeting'),
      api = request(app.getHttpServer());
    const guest = await connect();
    const denied = event(guest, 'access:denied');
    guest.emit('join-meet', { roomId: workspace.id, name: 'Guest' });
    await denied;
    await api
      .patch(`/workspaces/${workspace.id}`)
      .set('Cookie', owner)
      .send({ guestRole: 'viewer' })
      .expect(200);
    const allowed = await connect();
    expect((await joinBoard(allowed, workspace.id)).role).toBe('viewer');
    const participants = event<unknown[]>(allowed, 'room:participants');
    allowed.emit('join-meet', { roomId: workspace.id, name: 'Guest' });
    expect(await participants).toHaveLength(1);
    const revoked = event(allowed, 'disconnect');
    await api
      .patch(`/workspaces/${workspace.id}`)
      .set('Cookie', owner)
      .send({ guestRole: 'none' });
    await revoked;
  });
  it('persists an uploaded avatar and name, rejects invalid photos and supports avatar removal', async () => {
    const cookie = await signup('profile@example.com');
    const api = request(app.getHttpServer());
    const avatar =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    await api
      .patch('/auth/profile')
      .set('Cookie', cookie)
      .send({ name: '  Taylor Chen  ', avatar })
      .expect(200);
    const saved = await api.get('/auth/me').set('Cookie', cookie).expect(200);
    expect(saved.body).toMatchObject({ name: 'Taylor Chen', avatar });
    for (const value of [
      'data:image/png;base64,aGVsbG8=',
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      `data:image/png;base64,${Buffer.alloc(60_001).toString('base64')}`,
    ]) {
      await api
        .patch('/auth/profile')
        .set('Cookie', cookie)
        .send({ name: 'Taylor Chen', avatar: value })
        .expect(400);
    }
    await api
      .patch('/auth/profile')
      .set('Cookie', cookie)
      .send({ name: '   ', avatar: '' })
      .expect(400);
    expect((await api.get('/auth/me').set('Cookie', cookie)).body.avatar).toBe(
      avatar,
    );
    await api
      .patch('/auth/profile')
      .set('Cookie', cookie)
      .send({ name: 'Taylor Chen', avatar: '' })
      .expect(200);
    expect((await api.get('/auth/me').set('Cookie', cookie)).body.avatar).toBe(
      '',
    );
  });
  it('allows retry after verification delivery failure and exposes the confirmed status on refresh', async () => {
    const cookie = await signup('verify@example.com', false);
    const api = request(app.getHttpServer());
    send.mockRejectedValueOnce(
      new ServiceUnavailableException('Provider unavailable'),
    );
    await api
      .post('/auth/verification')
      .set('Cookie', cookie)
      .send({})
      .expect(503);
    expect(
      (await api.get('/auth/me').set('Cookie', cookie)).body.verified,
    ).toBe(false);
    await api
      .post('/auth/verification')
      .set('Cookie', cookie)
      .send({})
      .expect(201);
    await api
      .post('/auth/verify')
      .send({ token: emailToken('Verify', 'verify@example.com') })
      .expect(201);
    expect(
      (await api.get('/auth/me').set('Cookie', cookie)).body.verified,
    ).toBe(true);
    const sent = messages.length;
    await api
      .post('/auth/verification')
      .set('Cookie', cookie)
      .send({})
      .expect(201);
    expect(messages).toHaveLength(sent);
    await api
      .post('/auth/verification')
      .set('Cookie', cookie)
      .send({})
      .expect(429);
  });
  it('updates profile safely and invalidates every session and socket on password change', async () => {
    const cookie = await signup('owner@example.com'),
      api = request(app.getHttpServer());
    const second = cookieFrom(
      await api
        .post('/auth/login')
        .send({ email: 'owner@example.com', password: 'secure-password' }),
    );
    await api
      .patch('/auth/profile')
      .set('Cookie', cookie)
      .send({ name: 'New name', avatar: 'https://tracker.example/a.svg' })
      .expect(400);
    const result = await api
      .patch('/auth/profile')
      .set('Cookie', cookie)
      .send({ name: 'New name', avatar: '' })
      .expect(200);
    expect(result.body.name).toBe('New name');
    expect(result.body.hash).toBeUndefined();
    await api
      .post('/auth/password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'secure-password', password: 'secure-password' })
      .expect(400);
    await api.get('/auth/me').set('Cookie', cookie).expect(200);
    const socket = await connect(cookie);
    const disconnected = event(socket, 'disconnect');
    await api
      .post('/auth/password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'wrong', password: 'new-password' })
      .expect(401);
    const changed = await api
      .post('/auth/password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'secure-password', password: 'new-password' })
      .expect(201);
    const cleared = changed.headers['set-cookie'] as unknown as string[];
    expect(
      cleared.some(
        (cookie) =>
          cookie.includes('Path=/api;') &&
          cookie.startsWith('syncflow_session=;'),
      ),
    ).toBe(true);
    expect(
      cleared.some(
        (cookie) =>
          cookie.includes('Path=/api/auth;') &&
          cookie.startsWith('syncflow_session=;'),
      ),
    ).toBe(true);
    await disconnected;
    await api.get('/auth/me').set('Cookie', second).expect(401);
    await api.get('/auth/me').set('Cookie', cookie).expect(401);
    await api
      .post('/auth/login')
      .send({ email: 'owner@example.com', password: 'new-password' })
      .expect(201);
  });
  it('uses expiring single-use email tokens, returns neutral reset responses, and revokes old sessions after recovery', async () => {
    const cookie = await signup('owner@example.com', false),
      api = request(app.getHttpServer());
    const verification = emailToken('Verify', 'owner@example.com');
    await api.post('/auth/verify').send({ token: verification }).expect(201);
    await api.post('/auth/verify').send({ token: verification }).expect(400);
    const known = await api
      .post('/auth/forgot-password')
      .send({ email: 'owner@example.com' })
      .expect(201);
    const unknown = await api
      .post('/auth/forgot-password')
      .send({ email: 'missing@example.com' })
      .expect(201);
    expect(known.body).toEqual(unknown.body);
    const token = emailToken('Reset', 'owner@example.com');
    await api
      .post('/auth/reset-password')
      .send({ token, password: 'recovered-password' })
      .expect(201);
    await api
      .post('/auth/reset-password')
      .send({ token, password: 'recovered-password' })
      .expect(400);
    await api.get('/auth/me').set('Cookie', cookie).expect(401);
    await api
      .post('/auth/login')
      .send({ email: 'owner@example.com', password: 'secure-password' })
      .expect(401);
    const current = cookieFrom(
      await api
        .post('/auth/login')
        .send({ email: 'owner@example.com', password: 'recovered-password' })
        .expect(201),
    );
    expect(
      (await api.get('/auth/me').set('Cookie', current)).body.verified,
    ).toBe(true);
    await api
      .post('/auth/forgot-password')
      .send({ email: 'owner@example.com' });
    const expired = emailToken('Reset', 'owner@example.com');
    await app
      .get(StorageService)
      .update<{ expires: number }>('reset', tokenHash(expired), (t) => ({
        ...t,
        expires: 0,
      }));
    await api
      .post('/auth/reset-password')
      .send({ token: expired, password: 'another-password' })
      .expect(400);
  });
  it('does not reuse socket tickets and closes sockets after logout', async () => {
    const cookie = await signup('owner@example.com'),
      api = request(app.getHttpServer());
    const ticket = (
      await api.post('/auth/socket-ticket').set('Cookie', cookie).send({})
    ).body.ticket;
    const socket = io(url, {
      transports: ['websocket'],
      autoConnect: false,
      auth: { ticket },
    });
    sockets.push(socket);
    const connected = event(socket, 'connect');
    socket.connect();
    await connected;
    const other = io(url, {
      transports: ['websocket'],
      autoConnect: false,
      auth: { ticket },
    });
    sockets.push(other);
    const failed = event(other, 'connect_error');
    other.connect();
    await failed;
    const disconnected = event(socket, 'disconnect');
    await api.post('/auth/logout').set('Cookie', cookie).send({}).expect(201);
    await disconnected;
  });
  it('never leaks password material in profile or workspace data', async () => {
    const cookie = await signup('owner@example.com'),
      api = request(app.getHttpServer());
    await create(cookie);
    const user = await app
      .get(StorageService)
      .read<User>('user', 'owner@example.com');
    for (const path of ['/auth/me', '/workspaces']) {
      const response = await api.get(path).set('Cookie', cookie).expect(200);
      expect(JSON.stringify(response.body)).not.toContain(user!.hash);
      expect(JSON.stringify(response.body)).not.toContain(user!.salt);
    }
  });
  it('reports unavailable email equally for all accounts and exposes no configuration secrets', async () => {
    const cookie = await signup('email-status@example.com', false);
    const api = request(app.getHttpServer());
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('RENDER', 'true');
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('EMAIL_FROM', '');
    vi.stubEnv('CLIENT_URL', '');
    await api.get('/auth/email-status').expect(401);
    const status = await api
      .get('/auth/email-status')
      .set('Cookie', cookie)
      .expect(200);
    expect(status.body).toEqual({ configured: false });
    await api
      .post('/auth/verification')
      .set('Cookie', cookie)
      .set('Origin', 'https://syncflow-space.vercel.app')
      .send({})
      .expect(503);
    const known = await api
      .post('/auth/forgot-password')
      .send({ email: 'email-status@example.com' })
      .expect(503);
    const unknown = await api
      .post('/auth/forgot-password')
      .send({ email: 'unknown@example.com' })
      .expect(503);
    expect(known.body).toEqual(unknown.body);
    const created = await api
      .post('/auth/signup')
      .send({
        name: 'New user',
        email: 'new-email@example.com',
        password: 'test-password',
      })
      .expect(201);
    expect(created.body.verificationSent).toBe(false);
    expect(
      (created.headers['set-cookie'] as unknown as string[]).join(' '),
    ).toContain('Secure');
    vi.stubEnv('RESEND_API_KEY', 're_test_not_a_real_key');
    vi.stubEnv('EMAIL_FROM', 'noreply@example.com');
    expect(
      (await api.get('/auth/email-status').set('Cookie', cookie).expect(200))
        .body,
    ).toEqual({ configured: true });
  });
  it('scopes verification resends to the account rather than throttling every user behind the same proxy', async () => {
    const first = await signup('first@example.com', false);
    const second = await signup('second@example.com', false);
    const api = request(app.getHttpServer());
    for (let attempt = 0; attempt < 3; attempt++) {
      const sent = await api
        .post('/auth/verification')
        .set('Cookie', first)
        .send({})
        .expect(201);
      expect(sent.body.emailSent).toBe(true);
    }
    await api
      .post('/auth/verification')
      .set('Cookie', first)
      .send({})
      .expect(429);
    await api
      .post('/auth/verification')
      .set('Cookie', second)
      .send({})
      .expect(201);
  });
  it('revokes obsolete invitations when a member is downgraded or removed', async () => {
    const owner = await signup('owner@example.com');
    const member = await signup('member@example.com');
    const workspace = await create(owner);
    const api = request(app.getHttpServer());
    await api
      .patch(`/workspaces/${workspace.id}/members`)
      .set('Cookie', owner)
      .send({ email: 'member@example.com', role: 'editor' })
      .expect(200);
    const invite = (
      await api
        .post(`/workspaces/${workspace.id}/invitations`)
        .set('Cookie', owner)
        .send({ email: 'member@example.com', role: 'editor' })
        .expect(201)
    ).body;
    await api
      .patch(`/workspaces/${workspace.id}/members`)
      .set('Cookie', owner)
      .send({ email: 'member@example.com', role: 'viewer' })
      .expect(200);
    await api
      .post('/workspaces/accept-invitation')
      .set('Cookie', member)
      .send({ token: new URL(invite.url).hash.slice(7) })
      .expect(400);
    expect(
      (await api.get(`/workspaces/${workspace.id}`).set('Cookie', member)).body
        .role,
    ).toBe('viewer');
    const next = (
      await api
        .post(`/workspaces/${workspace.id}/invitations`)
        .set('Cookie', owner)
        .send({ email: 'member@example.com', role: 'viewer' })
    ).body;
    await api
      .patch(`/workspaces/${workspace.id}/members`)
      .set('Cookie', owner)
      .send({ email: 'member@example.com', role: 'remove' })
      .expect(200);
    await api
      .post('/workspaces/accept-invitation')
      .set('Cookie', member)
      .send({ token: new URL(next.url).hash.slice(7) })
      .expect(400);
    await api
      .get(`/workspaces/${workspace.id}`)
      .set('Cookie', member)
      .expect(403);
  });
});
