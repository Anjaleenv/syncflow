import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppModule } from '../src/app.module.js';

describe('Authentication', () => {
  let app: INestApplication;
  let directory: string;
  let previous: string | undefined;
  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'syncflow-auth-'));
    previous = process.env.SQLITE_PATH;
    process.env.SQLITE_PATH = join(directory, 'test.sqlite');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    if (previous === undefined) delete process.env.SQLITE_PATH;
    else process.env.SQLITE_PATH = previous;
    rmSync(directory, { recursive: true, force: true });
  });
  it('creates an account, authenticates, rejects invalid credentials and revokes logout sessions', async () => {
    const api = request(app.getHttpServer());
    const credentials = {
      email: 'Person@example.com',
      password: 'a-good-password',
      name: 'Person',
    };
    await api
      .post('/auth/signup')
      .send({ ...credentials, password: 'short' })
      .expect(400);
    const signup = await api.post('/auth/signup').send(credentials).expect(201);
    expect(signup.body).toMatchObject({
      name: 'Person',
      email: 'person@example.com',
    });
    const cookie = (signup.headers['set-cookie'] as unknown as string[])
      .find(
        (value: string) =>
          value.startsWith('syncflow_session=') &&
          !value.startsWith('syncflow_session=;'),
      )!
      .split(';')[0];
    expect(
      (signup.headers['set-cookie'] as unknown as string[]).join(' '),
    ).toContain('HttpOnly');
    await api.get('/auth/me').set('Cookie', cookie).expect(200);
    await api.post('/auth/signup').send(credentials).expect(409);
    await api
      .post('/auth/login')
      .send({ ...credentials, password: 'incorrect-password' })
      .expect(401);
    await api.post('/auth/login').send(credentials).expect(201);
    await api.post('/auth/logout').set('Cookie', cookie).send({}).expect(201);
    await api.get('/auth/me').set('Cookie', cookie).expect(401);
    await api.get('/auth/me').expect(401);
    await api
      .post('/auth/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send(credentials)
      .expect(403);
  });
});
