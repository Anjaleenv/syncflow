var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { clientOrigin } from './public-origin.js';
import { Injectable, UnauthorizedException, BadRequestException, ForbiddenException, HttpException, } from '@nestjs/common';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual, } from 'node:crypto';
import { promisify } from 'node:util';
import { StorageService } from './storage.service.js';
const scrypt = promisify(scryptCallback);
export const tokenHash = (token) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');
export function emailAddress(value) {
    if (typeof value !== 'string' ||
        value.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
        throw new BadRequestException('Enter a valid email address');
    return value.trim().toLowerCase();
}
export function passwordValue(value) {
    if (typeof value !== 'string' || value.length < 8 || value.length > 128)
        throw new BadRequestException('Password must contain 8–128 characters');
    return value;
}
export async function passwordHash(password) {
    const salt = randomBytes(16).toString('hex');
    return {
        salt,
        hash: (await scrypt(password, salt, 64)).toString('hex'),
    };
}
export async function matchesPassword(user, password) {
    const candidate = (await scrypt(password, user?.salt || 'dummy-salt', 64));
    return !!user && timingSafeEqual(candidate, Buffer.from(user.hash, 'hex'));
}
let AuthService = class AuthService {
    storage;
    attempts = new Map();
    constructor(storage) {
        this.storage = storage;
    }
    mutation(req, limit = 60, identity) {
        if (!req.is('application/json'))
            throw new BadRequestException('JSON body required');
        if (req.headers['sec-fetch-site'] === 'cross-site')
            throw new ForbiddenException();
        if (req.headers.origin && req.headers.origin !== clientOrigin())
            throw new ForbiddenException();
        const key = `${identity ? `account:${identity}` : req.ip}:${req.path}`;
        const now = Date.now();
        for (const [ip, entry] of this.attempts)
            if (entry.until < now)
                this.attempts.delete(ip);
        const entry = this.attempts.get(key) || { count: 0, until: now + 60_000 };
        if (++entry.count > limit)
            throw new HttpException('Too many attempts. Try again in a minute.', 429);
        this.attempts.set(key, entry);
    }
    sessionKey(req) {
        const token = req.headers.cookie
            ?.split(';')
            .map((c) => c.trim())
            .find((c) => c.startsWith('syncflow_session='))
            ?.slice('syncflow_session='.length) || '';
        return tokenHash(token);
    }
    async fromSession(key) {
        const session = await this.storage.read('session', key);
        if (!session || session.expires < Date.now())
            return null;
        const user = await this.storage.read('user', session.email);
        return user && (user.authVersion || 0) === (session.authVersion || 0)
            ? user
            : null;
    }
    async optional(req) {
        return this.fromSession(this.sessionKey(req));
    }
    async require(req) {
        const user = await this.optional(req);
        if (!user)
            throw new UnauthorizedException('Please log in');
        return user;
    }
    publicUser(user) {
        return {
            name: user.name,
            email: user.email,
            avatar: user.avatar || '',
            verified: !!user.verified,
        };
    }
    verified(user) {
        if (!user.verified)
            throw new ForbiddenException('Verify your email in profile settings first');
    }
};
AuthService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [StorageService])
], AuthService);
export { AuthService };
//# sourceMappingURL=auth.service.js.map