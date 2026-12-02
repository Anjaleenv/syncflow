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
import { Body, Controller, Delete, Get, Param, Post, Req, Res, ForbiddenException, } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import { AuthService } from './auth.service.js';
import { WorkspacesService } from './workspaces.service.js';
let MeetingsController = class MeetingsController {
    storage;
    auth;
    spaces;
    accessEvents;
    constructor(storage, auth, spaces, accessEvents) {
        this.storage = storage;
        this.auth = auth;
        this.spaces = spaces;
        this.accessEvents = accessEvents;
    }
    async list(req, res) {
        res.setHeader('Cache-Control', 'no-store');
        const user = await this.auth.require(req);
        const workspaces = await this.spaces.list(user);
        const accessible = new Map(workspaces.map((w) => [w.id, w]));
        return (await this.storage.listMeetings())
            .filter((m) => accessible.has(m.id))
            .map((m) => ({
            ...m,
            title: accessible.get(m.id).title,
            role: accessible.get(m.id).role,
        }));
    }
    async create(value, req) {
        this.auth.mutation(req);
        const user = await this.auth.require(req);
        const meeting = this.storage.normalizeMeeting(value);
        let workspace = await this.storage.read('workspace', meeting.id);
        if (!workspace) {
            if ((await this.storage.read('meeting', meeting.id)) ||
                (await this.storage.read('board', meeting.id)))
                throw new ForbiddenException('An existing shared room cannot be claimed');
            await this.storage.insert('workspace', meeting.id, {
                id: meeting.id,
                kind: 'meeting',
                title: meeting.title,
                owner: user.email,
                members: [],
                guestRole: 'none',
                createdAt: Date.now(),
            });
            workspace = await this.storage.read('workspace', meeting.id);
        }
        if (workspace?.owner !== user.email ||
            workspace.deleted ||
            workspace.kind !== 'meeting')
            throw new ForbiddenException('Only the meeting owner can schedule it');
        return this.storage.saveMeeting(meeting);
    }
    async delete(id, req) {
        this.auth.mutation(req);
        await this.spaces.owner(id, await this.auth.require(req));
        await this.storage.update('workspace', id, (w) => ({
            ...w,
            deleted: true,
            guestRole: 'none',
            members: [],
        }));
        this.accessEvents.workspace(id);
        return this.storage.deleteMeeting(id);
    }
};
__decorate([
    Get(),
    __param(0, Req()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], MeetingsController.prototype, "list", null);
__decorate([
    Post(),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], MeetingsController.prototype, "create", null);
__decorate([
    Delete(':id'),
    __param(0, Param('id')),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], MeetingsController.prototype, "delete", null);
MeetingsController = __decorate([
    Controller('meetings'),
    __metadata("design:paramtypes", [StorageService,
        AuthService,
        WorkspacesService,
        AccessEvents])
], MeetingsController);
export { MeetingsController };
//# sourceMappingURL=meetings.controller.js.map