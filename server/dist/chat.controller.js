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
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Req, Res, } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AuthService, tokenHash } from './auth.service.js';
import { StorageService } from './storage.service.js';
let ChatController = class ChatController {
    auth;
    storage;
    constructor(auth, storage) {
        this.auth = auth;
        this.storage = storage;
    }
    async identity(user) {
        const existing = await this.storage.read('chat-identity', user.email);
        if (existing)
            return existing;
        const identity = {
            email: user.email,
            code: randomBytes(10).toString('hex').toUpperCase(),
        };
        await this.storage.insert('chat-identity', user.email, identity);
        return (await this.storage.read('chat-identity', user.email));
    }
    async profile(email) {
        const user = await this.storage.read('user', email);
        if (!user)
            throw new NotFoundException('Contact no longer available');
        const identity = await this.identity(user);
        return { code: identity.code, name: user.name, avatar: user.avatar || '' };
    }
    async member(req, id) {
        const user = await this.auth.require(req);
        const conversation = await this.storage.read('direct-chat', id);
        if (!conversation?.members.includes(user.email))
            throw new NotFoundException('Chat not found');
        return { user, conversation };
    }
    async me(req, res) {
        res.setHeader('Cache-Control', 'no-store');
        return this.profile((await this.auth.require(req)).email);
    }
    async lookup(req, body) {
        const user = await this.auth.require(req);
        this.auth.mutation(req, 30, user.email);
        const code = typeof body.code === 'string'
            ? body.code.replace(/[\s-]/g, '').toUpperCase()
            : '';
        if (!/^[A-F0-9]{20}$/.test(code))
            throw new BadRequestException('Enter a valid chat code');
        const identity = (await this.storage.list('chat-identity')).find((item) => item.code === code);
        if (!identity)
            throw new NotFoundException('No profile found for this code');
        if (identity.email === user.email)
            throw new BadRequestException('This is your own code. Share it with a friend.');
        return { ...(await this.profile(identity.email)) };
    }
    async start(req, body) {
        const user = await this.auth.require(req);
        const profile = await this.lookup(req, body);
        const identity = (await this.storage.list('chat-identity')).find((item) => item.code === profile.code);
        const members = [user.email, identity.email].sort();
        const id = tokenHash(JSON.stringify(members));
        await this.storage.insert('direct-chat', id, {
            id,
            members,
            createdAt: Date.now(),
        });
        return { id, contact: profile };
    }
    async contacts(req, res) {
        res.setHeader('Cache-Control', 'no-store');
        const user = await this.auth.require(req);
        const conversations = (await this.storage.list('direct-chat')).filter((item) => item.members.includes(user.email));
        return Promise.all(conversations.map(async (item) => ({
            id: item.id,
            contact: await this.profile(item.members.find((email) => email !== user.email)),
        })));
    }
    async history(req, id, res) {
        res.setHeader('Cache-Control', 'no-store');
        const { user } = await this.member(req, id);
        return (await this.storage.list(`direct-message:${id}`))
            .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))
            .map((item) => ({
            id: item.id,
            text: item.text,
            timestamp: item.timestamp,
            mine: item.sender === user.email,
        }));
    }
    async send(req, id, body) {
        const { user } = await this.member(req, id);
        this.auth.mutation(req, 120, user.email);
        if (typeof body.text !== 'string' ||
            !body.text.trim() ||
            body.text.length > 4000)
            throw new BadRequestException('Messages must contain 1–4,000 characters');
        if (typeof body.id !== 'string' || !/^[a-f0-9-]{36}$/.test(body.id))
            throw new BadRequestException('Invalid message ID');
        const message = {
            id: body.id,
            conversationId: id,
            sender: user.email,
            text: body.text.trim(),
            timestamp: Date.now(),
        };
        await this.storage.insert(`direct-message:${id}`, tokenHash(user.email + body.id), message);
        return { ok: true };
    }
};
__decorate([
    Get('me'),
    __param(0, Req()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ChatController.prototype, "me", null);
__decorate([
    Post('lookup'),
    __param(0, Req()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ChatController.prototype, "lookup", null);
__decorate([
    Post('conversations'),
    __param(0, Req()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ChatController.prototype, "start", null);
__decorate([
    Get('conversations'),
    __param(0, Req()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ChatController.prototype, "contacts", null);
__decorate([
    Get('conversations/:id/messages'),
    __param(0, Req()),
    __param(1, Param('id')),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ChatController.prototype, "history", null);
__decorate([
    Post('conversations/:id/messages'),
    __param(0, Req()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ChatController.prototype, "send", null);
ChatController = __decorate([
    Controller('chat'),
    __metadata("design:paramtypes", [AuthService,
        StorageService])
], ChatController);
export { ChatController };
//# sourceMappingURL=chat.controller.js.map