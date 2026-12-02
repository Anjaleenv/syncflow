import { clientOrigin } from './public-origin.js';
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
  HttpException,
} from '@nestjs/common';
import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import type { Request } from 'express';
import { StorageService } from './storage.service.js';
const scrypt = promisify(scryptCallback);
export interface User {
  name: string;
  email: string;
  salt: string;
  hash: string;
  avatar?: string;
  verified?: boolean;
  authVersion?: number;
}
export interface Session {
  email: string;
  expires: number;
  authVersion?: number;
}
export const tokenHash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');
export function emailAddress(value: unknown) {
  if (
    typeof value !== 'string' ||
    value.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  )
    throw new BadRequestException('Enter a valid email address');
  return value.trim().toLowerCase();
}
export function passwordValue(value: unknown): string {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128)
    throw new BadRequestException('Password must contain 8–128 characters');
  return value;
}
export async function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex');
  return {
    salt,
    hash: ((await scrypt(password, salt, 64)) as Buffer).toString('hex'),
  };
}
export async function matchesPassword(user: User | null, password: string) {
  const candidate = (await scrypt(
    password,
    user?.salt || 'dummy-salt',
    64,
  )) as Buffer;
  return !!user && timingSafeEqual(candidate, Buffer.from(user.hash, 'hex'));
}
@Injectable()
export class AuthService {
  private attempts = new Map<string, { count: number; until: number }>();
  constructor(private readonly storage: StorageService) {}
  mutation(req: Request, limit = 60, identity?: string) {
    if (!req.is('application/json'))
      throw new BadRequestException('JSON body required');
    if (req.headers['sec-fetch-site'] === 'cross-site')
      throw new ForbiddenException();
    if (req.headers.origin && req.headers.origin !== clientOrigin())
      throw new ForbiddenException();
    const key = `${identity ? `account:${identity}` : req.ip}:${req.path}`;
    const now = Date.now();
    for (const [ip, entry] of this.attempts)
      if (entry.until < now) this.attempts.delete(ip);
    const entry = this.attempts.get(key) || { count: 0, until: now + 60_000 };
    if (++entry.count > limit)
      throw new HttpException('Too many attempts. Try again in a minute.', 429);
    this.attempts.set(key, entry);
  }
  sessionKey(req: Request) {
    const token =
      req.headers.cookie
        ?.split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith('syncflow_session='))
        ?.slice('syncflow_session='.length) || '';
    return tokenHash(token);
  }
  async fromSession(key: string): Promise<User | null> {
    const session = await this.storage.read<Session>('session', key);
    if (!session || session.expires < Date.now()) return null;
    const user = await this.storage.read<User>('user', session.email);
    return user && (user.authVersion || 0) === (session.authVersion || 0)
      ? user
      : null;
  }
  async optional(req: Request) {
    return this.fromSession(this.sessionKey(req));
  }
  async require(req: Request) {
    const user = await this.optional(req);
    if (!user) throw new UnauthorizedException('Please log in');
    return user;
  }
  publicUser(user: User) {
    return {
      name: user.name,
      email: user.email,
      avatar: user.avatar || '',
      verified: !!user.verified,
    };
  }
  verified(user: User) {
    if (!user.verified)
      throw new ForbiddenException(
        'Verify your email in profile settings first',
      );
  }
}
