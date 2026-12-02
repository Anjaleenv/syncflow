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
import { AccessEvents } from './access-events.service.js';
import { Controller, Get, Post, Patch, Delete, Body, Param, Req, Res, BadRequestException, ForbiddenException, } from '@nestjs/common';
import { AuthService, emailAddress, newToken, tokenHash, } from './auth.service.js';
import { StorageService } from './storage.service.js';
import { WorkspacesService } from './workspaces.service.js';
import { MailService } from './mail.service.js';
let WorkspacesController = class WorkspacesController {
    storage;
    auth;
    spaces;
    mail;
    accessEvents;
    constructor(storage, auth, spaces, mail, accessEvents) {
        this.storage = storage;
        this.auth = auth;
        this.spaces = spaces;
        this.mail = mail;
        this.accessEvents = accessEvents;
    }
    async list(req, res) {
        res.setHeader('Cache-Control', 'no-store');
        return this.spaces.list(await this.auth.require(req));
    }
    async create(body, req) {
        this.auth.mutation(req);
        const user = await this.auth.require(req);
        return this.spaces.summary(await this.spaces.create(user, body?.kind, body?.title), user);
    }
    async accept(body, req) {
        this.auth.mutation(req, 20);
        const user = await this.auth.require(req);
        this.auth.verified(user);
        if (typeof body?.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token))
            throw new BadRequestException('Invalid invitation');
        const key = tokenHash(body.token);
        const invitation = await this.storage.read('invitation', key);
        if (!invitation || invitation.expires < Date.now())
            throw new BadRequestException('Invitation expired or revoked');
        if (invitation.email !== user.email)
            throw new ForbiddenException('Log in with the email address this invitation was sent to');
        const workspace = await this.storage.read('workspace', invitation.workspaceId);
        if (!workspace || workspace.deleted)
            throw new BadRequestException('Workspace no longer exists');
        if (!(await this.storage.take('invitation', key)))
            throw new BadRequestException('Invitation already used or revoked');
        const updated = await this.storage.update('workspace', workspace.id, (current) => {
            if (current.deleted)
                throw new BadRequestException('Workspace no longer exists');
            if (current.owner === user.email)
                return current;
            return {
                ...current,
                members: [
                    ...current.members.filter((m) => m.email !== user.email),
                    { email: user.email, role: invitation.role },
                ],
            };
        });
        return this.spaces.summary(updated, user);
    }
    async get(id, req, res) {
        res.setHeader('Cache-Control', 'no-store');
        const user = await this.auth.optional(req);
        const { workspace, role } = await this.spaces.access(id, user);
        return workspace
            ? this.spaces.summary(workspace, user)
            : {
                id,
                kind: 'board',
                title: 'Shared workspace',
                role,
                guestRole: 'editor',
                legacy: true,
            };
    }
    async visit(id, req, body) {
        this.auth.mutation(req, 120);
        const user = await this.auth.require(req);
        const { workspace } = await this.spaces.access(id, user);
        await this.storage.write('recent', tokenHash(`${user.email}:${id}`), {
            email: user.email,
            id,
            lastOpened: Date.now(),
            kind: workspace?.kind || (body?.kind === 'meeting' ? 'meeting' : 'board'),
        });
        return { ok: true };
    }
    async update(id, body, req) {
        this.auth.mutation(req);
        const user = await this.auth.require(req);
        await this.spaces.owner(id, user);
        if (body?.title !== undefined &&
            (typeof body.title !== 'string' ||
                !body.title.trim() ||
                body.title.trim().length > 200))
            throw new BadRequestException('Title must contain 1–200 characters');
        if (body?.guestRole !== undefined &&
            !['none', 'editor', 'viewer'].includes(body.guestRole))
            throw new BadRequestException('Invalid guest role');
        const updated = await this.storage.update('workspace', id, (current) => ({
            ...current,
            title: typeof body.title === 'string' ? body.title.trim() : current.title,
            guestRole: body.guestRole || current.guestRole,
        }));
        this.accessEvents.workspace(id);
        return this.spaces.summary(updated, user);
    }
    async remove(id, req) {
        this.auth.mutation(req);
        const user = await this.auth.require(req);
        await this.spaces.owner(id, user);
        await this.storage.update('workspace', id, (w) => ({
            ...w,
            deleted: true,
            guestRole: 'none',
            members: [],
        }));
        this.accessEvents.workspace(id);
        return { ok: true };
    }
    async member(id, body, req) {
        this.auth.mutation(req);
        const user = await this.auth.require(req);
        await this.spaces.owner(id, user);
        const email = emailAddress(body?.email);
        if (email === user.email ||
            !['editor', 'viewer', 'remove'].includes(body?.role))
            throw new BadRequestException('Choose an editor/viewer role or remove a member');
        const workspace = await this.storage.update('workspace', id, (current) => ({
            ...current,
            members: [
                ...current.members.filter((m) => m.email !== email),
                ...(body.role === 'remove'
                    ? []
                    : [{ email, role: body.role }]),
            ],
        }));
        const pending = await this.storage.list('invitation');
        await Promise.all(pending
            .filter((i) => i.workspaceId === id && i.email === email)
            .map((i) => this.storage.remove('invitation', i.id)));
        this.accessEvents.workspace(id);
        return this.spaces.summary(workspace, user);
    }
    async invitations(id, req, res) {
        res.setHeader('Cache-Control', 'no-store');
        await this.spaces.owner(id, await this.auth.require(req));
        return (await this.storage.list('invitation')).filter((i) => i.workspaceId === id && i.expires > Date.now());
    }
    async invite(id, body, req) {
        this.auth.mutation(req, 10);
        const user = await this.auth.require(req);
        this.auth.verified(user);
        const workspace = await this.spaces.owner(id, user);
        const email = emailAddress(body?.email);
        if (email === user.email ||
            !['editor', 'viewer'].includes(body?.role))
            throw new BadRequestException('Choose a teammate and editor/viewer role');
        const token = newToken(), key = tokenHash(token);
        const invitation = {
            id: key,
            workspaceId: id,
            email,
            role: body.role,
            expires: Date.now() + 7 * 24 * 60 * 60_000,
        };
        const url = this.mail.link('/invite', token);
        await this.storage.write('invitation', key, invitation);
        let emailSent = false;
        if (body.sendEmail === true) {
            try {
                const delivery = await this.mail.send(email, 'You are invited to a SyncFlow workspace', `${user.name} invited you to ${workspace.title} as ${invitation.role}.\nAccept within seven days: ${url}\nLog in or sign up with ${email} and verify your email to accept.`);
                emailSent = delivery === 'email';
            }
            catch {
            }
        }
        return { ...invitation, url, emailSent };
    }
    async revoke(id, invitationId, req) {
        this.auth.mutation(req);
        await this.spaces.owner(id, await this.auth.require(req));
        const invitation = await this.storage.read('invitation', invitationId);
        if (invitation?.workspaceId === id)
            await this.storage.remove('invitation', invitationId);
        return { ok: true };
    }
};
__decorate([
    Get(),
    __param(0, Req()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "list", null);
__decorate([
    Post(),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "create", null);
__decorate([
    Post('accept-invitation'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "accept", null);
__decorate([
    Get(':id'),
    __param(0, Param('id')),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "get", null);
__decorate([
    Post(':id/visit'),
    __param(0, Param('id')),
    __param(1, Req()),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "visit", null);
__decorate([
    Patch(':id'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "update", null);
__decorate([
    Delete(':id'),
    __param(0, Param('id')),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "remove", null);
__decorate([
    Patch(':id/members'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "member", null);
__decorate([
    Get(':id/invitations'),
    __param(0, Param('id')),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "invitations", null);
__decorate([
    Post(':id/invitations'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "invite", null);
__decorate([
    Delete(':id/invitations/:invitationId'),
    __param(0, Param('id')),
    __param(1, Param('invitationId')),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], WorkspacesController.prototype, "revoke", null);
WorkspacesController = __decorate([
    Controller('workspaces'),
    __metadata("design:paramtypes", [StorageService,
        AuthService,
        WorkspacesService,
        MailService,
        AccessEvents])
], WorkspacesController);
export { WorkspacesController };
//# sourceMappingURL=workspaces.controller.js.map