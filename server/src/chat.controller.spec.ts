import { ChatController } from './chat.controller.js';
import { StorageService } from './storage.service.js';
import { AuthService, type User } from './auth.service.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
describe('Private code-based chat', () => {
  let storage: StorageService, controller: ChatController, directory: string;
  const users = ['alice', 'bob', 'eve'].map(
    (name) =>
      ({ name, email: `${name}@example.invalid`, salt: '', hash: '' }) as User,
  );
  let current: User;
  const req = {} as Request;
  const res = { setHeader: vi.fn() } as unknown as Response;
  let oldPath: string | undefined, oldDatabase: string | undefined;
  beforeEach(async () => {
    oldPath = process.env.SQLITE_PATH;
    oldDatabase = process.env.DATABASE_URL;
    directory = mkdtempSync(join(tmpdir(), 'syncflow-chat-'));
    process.env.SQLITE_PATH = join(directory, 'test.sqlite');
    delete process.env.DATABASE_URL;
    storage = new StorageService();
    await storage.onModuleInit();
    for (const user of users) await storage.write('user', user.email, user);
    current = users[0];
    controller = new ChatController(
      {
        require: async () => current,
        mutation: () => {},
      } as unknown as AuthService,
      storage,
    );
  });
  afterEach(async () => {
    await storage.onApplicationShutdown();
    rmSync(directory, { recursive: true, force: true });
    if (oldPath === undefined) delete process.env.SQLITE_PATH;
    else process.env.SQLITE_PATH = oldPath;
    if (oldDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = oldDatabase;
  });
  it('keeps a stable code, previews only public fields, saves mutual contacts, and reuses chats', async () => {
    const alice = await controller.me(req, res);
    expect(await controller.me(req, res)).toEqual(alice);
    current = users[1];
    expect(
      await controller.lookup(req, { code: alice.code.toLowerCase() }),
    ).toEqual({ code: alice.code, name: 'alice', avatar: '' });
    const chat = await controller.start(req, { code: alice.code });
    expect((await controller.start(req, { code: alice.code })).id).toBe(
      chat.id,
    );
    expect(await controller.contacts(req, res)).toHaveLength(1);
    current = users[0];
    expect(await controller.contacts(req, res)).toHaveLength(1);
    await expect(controller.lookup(req, { code: alice.code })).rejects.toThrow(
      'own code',
    );
  });
  it('persists messages, prevents duplicate retries, and denies outsiders', async () => {
    const alice = await controller.me(req, res);
    current = users[1];
    const chat = await controller.start(req, { code: alice.code });
    const message = { id: randomUUID(), text: 'Hello Alice' };
    await controller.send(req, chat.id, message);
    await controller.send(req, chat.id, message);
    expect(await controller.history(req, chat.id, res)).toEqual([
      expect.objectContaining({ text: message.text, mine: true }),
    ]);
    current = users[0];
    expect((await controller.history(req, chat.id, res))[0].mine).toBe(false);
    await storage.onApplicationShutdown();
    storage = new StorageService();
    await storage.onModuleInit();
    controller = new ChatController(
      {
        require: async () => current,
        mutation: () => {},
      } as unknown as AuthService,
      storage,
    );
    expect(await controller.history(req, chat.id, res)).toHaveLength(1);
    current = users[2];
    await expect(controller.history(req, chat.id, res)).rejects.toThrow(
      'Chat not found',
    );
    await expect(
      controller.send(req, chat.id, { id: randomUUID(), text: 'intruder' }),
    ).rejects.toThrow('Chat not found');
    expect(await controller.contacts(req, res)).toEqual([]);
  });
});
