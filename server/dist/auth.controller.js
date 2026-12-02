var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { isDeployedEnvironment } from './public-origin.js';
import { avatarValue } from './avatar.js';
import { AccessEvents } from './access-events.service.js';
import { BadRequestException, Body, Controller, Get, Post, Patch, Req, Res, UnauthorizedException, ConflictException, Logger, } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import { AuthService, emailAddress, passwordValue, passwordHash, matchesPassword, newToken, tokenHash, } from './auth.service.js';
import { MailService } from './mail.service.js';
const lifetime = 7 * 24 * 60 * 60 * 1000;
let AuthController = class AuthController {
    storage;
    auth;
    mail;
    accessEvents;
    constructor(storage, auth, mail, accessEvents) {
        this.storage = storage;
        this.auth = auth;
        this.mail = mail;
        this.accessEvents = accessEvents;
    }
    async session(user, res) {
        const token = newToken();
        await this.storage.write('session', tokenHash(token), {
            email: user.email,
            expires: Date.now() + lifetime,
            authVersion: user.authVersion || 0,
        });
        res.clearCookie('syncflow_session', { path: '/api/auth' });
        res.cookie('syncflow_session', token, {
            httpOnly: true,
            secure: isDeployedEnvironment(),
            sameSite: 'lax',
            path: '/api',
            maxAge: lifetime,
        });
        res.setHeader('Cache-Control', 'no-store');
        return this.auth.publicUser(user);
    }
    async emailToken(user, kind) {
        this.mail.ensureAvailable();
        const token = newToken();
        const key = tokenHash(token);
        await this.storage.write(kind, key, {
            email: user.email,
            expires: Date.now() + (kind === 'verify' ? 24 * 60 : 30) * 60_000,
            authVersion: user.authVersion || 0,
        });
        try {
            return await this.mail.send(user.email, kind === 'verify'
                ? 'Verify your SyncFlow email'
                : 'Reset your SyncFlow password', `${kind === 'verify' ? 'Confirm your email address' : 'Choose a new password'}: ${this.mail.link(kind === 'verify' ? '/verify-email' : '/reset-password', token)}\nThis link expires ${kind === 'verify' ? 'in 24 hours' : 'in 30 minutes'}. If you did not request this, ignore this message.`);
        }
        catch (error) {
            await this.storage.remove(kind, key);
            throw error;
        }
    }
    async signup(body, req, res) {
        this.auth.mutation(req, 20);
        const email = emailAddress(body?.email), password = passwordValue(body?.password);
        if (typeof body?.name !== 'string' ||
            !body.name.trim() ||
            body.name.trim().length > 100)
            throw new BadRequestException('Name must contain 1–100 characters');
        const user = {
            name: body.name.trim(),
            email,
            ...(await passwordHash(password)),
            verified: false,
            authVersion: 0,
        };
        if (!(await this.storage.insert('user', email, user)))
            throw new ConflictException('An account with this email already exists');
        let verificationSent = true;
        try {
            verificationSent = (await this.emailToken(user, 'verify')) === 'email';
        }
        catch {
            verificationSent = false;
            Logger.warn('Account created; verification delivery failed. The user can resend from settings.', 'AuthController');
        }
        return { ...(await this.session(user, res)), verificationSent };
    }
    async login(body, req, res) {
        this.auth.mutation(req, 20);
        const email = emailAddress(body?.email), password = passwordValue(body?.password);
        const user = await this.storage.read('user', email);
        if (!(await matchesPassword(user, password)))
            throw new UnauthorizedException('Invalid email or password');
        return this.session(user, res);
    }
    async me(req, res) {
        res.setHeader('Cache-Control', 'no-store');
        return this.auth.publicUser(await this.auth.require(req));
    }
    async logout(req, res) {
        this.auth.mutation(req);
        await this.storage.remove('session', this.auth.sessionKey(req));
        this.accessEvents.session(this.auth.sessionKey(req));
        for (const path of ['/api', '/api/auth'])
            res.clearCookie('syncflow_session', {
                path,
                httpOnly: true,
                sameSite: 'lax',
                secure: isDeployedEnvironment(),
            });
        res.setHeader('Cache-Control', 'no-store');
        return { ok: true };
    }
    async profile(body, req) {
        this.auth.mutation(req);
        const user = await this.auth.require(req);
        if (typeof body?.name !== 'string' ||
            !body.name.trim() ||
            body.name.trim().length > 100)
            throw new BadRequestException('Name must contain 1–100 characters');
        const avatar = avatarValue(body.avatar);
        const updated = await this.storage.update('user', user.email, (current) => ({ ...current, name: body.name.trim(), avatar }));
        return this.auth.publicUser(updated);
    }
    async password(body, req, res) {
        this.auth.mutation(req, 20);
        const user = await this.auth.require(req);
        const password = passwordValue(body?.password);
        if (typeof body?.currentPassword !== 'string' ||
            !(await matchesPassword(user, body.currentPassword)))
            throw new UnauthorizedException('Current password is incorrect');
        if (password === body.currentPassword)
            throw new BadRequestException('Choose a password different from your current password');
        const hashed = await passwordHash(password);
        await this.storage.update('user', user.email, (current) => {
            if (current.hash !== user.hash)
                throw new UnauthorizedException('Account changed. Please log in again.');
            return {
                ...current,
                ...hashed,
                authVersion: (current.authVersion || 0) + 1,
            };
        });
        this.accessEvents.account(user.email);
        for (const path of ['/api', '/api/auth'])
            res.clearCookie('syncflow_session', {
                path,
                httpOnly: true,
                sameSite: 'lax',
                secure: isDeployedEnvironment(),
            });
        res.setHeader('Cache-Control', 'no-store');
        return { ok: true };
    }
    async verification(req) {
        const user = await this.auth.require(req);
        this.auth.mutation(req, 3, user.email);
        if (user.verified)
            return { message: 'Your email is already verified.', emailSent: false };
        const delivery = await this.emailToken(user, 'verify');
        return {
            message: delivery === 'email'
                ? 'Verification email sent. Check your inbox and spam folder.'
                : 'A test verification link was written to the local server console. No email was sent.',
            emailSent: delivery === 'email',
        };
    }
    async emailStatus(req, res) {
        await this.auth.require(req);
        res.setHeader('Cache-Control', 'no-store');
        return { configured: this.mail.configured() };
    }
    async verify(body, req) {
        this.auth.mutation(req, 20);
        const token = await this.consume('verify', body?.token);
        await this.storage.update('user', token.email, (user) => {
            if ((user.authVersion || 0) !== token.authVersion)
                throw new BadRequestException('Link is no longer valid. Request a new one.');
            return { ...user, verified: true };
        });
        return { ok: true };
    }
    async forgot(body, req) {
        this.auth.mutation(req, 3);
        const email = emailAddress(body?.email);
        this.mail.ensureAvailable();
        const user = await this.storage.read('user', email);
        if (user) {
            try {
                await this.emailToken(user, 'reset');
            }
            catch {
                Logger.warn('Password reset delivery failed', 'AuthController');
            }
        }
        return {
            message: 'If an account exists, a password reset link will be sent.',
        };
    }
    async consume(kind, raw) {
        if (typeof raw !== 'string' || !/^[a-f0-9]{64}$/.test(raw))
            throw new BadRequestException('Invalid link');
        const token = await this.storage.take(kind, tokenHash(raw));
        if (!token || token.expires < Date.now())
            throw new BadRequestException('This link has expired or was already used. Request a new one.');
        return token;
    }
    async reset(body, req) {
        this.auth.mutation(req, 20);
        const password = passwordValue(body?.password);
        const token = await this.consume('reset', body?.token);
        const hashed = await passwordHash(password);
        await this.storage.update('user', token.email, (user) => {
            if ((user.authVersion || 0) !== token.authVersion)
                throw new BadRequestException('Link is no longer valid. Request a new one.');
            return { ...user, ...hashed, authVersion: (user.authVersion || 0) + 1 };
        });
        this.accessEvents.account(token.email);
        return { ok: true };
    }
    async ticket(req, res) {
        this.auth.mutation(req, 120);
        await this.auth.require(req);
        const ticket = newToken();
        await this.storage.write('socket-ticket', tokenHash(ticket), {
            sessionKey: this.auth.sessionKey(req),
            expires: Date.now() + 30_000,
        });
        res.setHeader('Cache-Control', 'no-store');
        return { ticket };
    }
};
__decorate([
    Post('signup'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "signup", null);
__decorate([
    Post('login'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    Get('me'),
    __param(0, Req()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "me", null);
__decorate([
    Post('logout'),
    __param(0, Req()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    Patch('profile'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "profile", null);
__decorate([
    Post('password'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "password", null);
__decorate([
    Post('verification'),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "verification", null);
__decorate([
    Get('email-status'),
    __param(0, Req()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "emailStatus", null);
__decorate([
    Post('verify'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "verify", null);
__decorate([
    Post('forgot-password'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "forgot", null);
__decorate([
    Post('reset-password'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "reset", null);
__decorate([
    Post('socket-ticket'),
    __param(0, Req()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "ticket", null);
AuthController = __decorate([
    Controller('auth'),
    __metadata("design:paramtypes", [StorageService,
        AuthService,
        MailService,
        AccessEvents])
], AuthController);
export { AuthController };
//# sourceMappingURL=auth.controller.js.map