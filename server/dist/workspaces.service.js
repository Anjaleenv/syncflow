var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, ForbiddenException, NotFoundException, BadRequestException, } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { StorageService } from './storage.service.js';
let WorkspacesService = class WorkspacesService {
    storage;
    constructor(storage) {
        this.storage = storage;
    }
    role(workspace, user) {
        if (workspace.deleted)
            return null;
        if (user?.email === workspace.owner)
            return 'owner';
        return (workspace.members.find((member) => user?.verified && member.email === user.email)?.role || (workspace.guestRole === 'none' ? null : workspace.guestRole));
    }
    async access(id, user, edit = false) {
        if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id))
            throw new BadRequestException('Invalid workspace');
        const workspace = await this.storage.read('workspace', id);
        const role = workspace ? this.role(workspace, user) : 'editor';
        if (!role || (edit && role === 'viewer'))
            throw new ForbiddenException('You do not have permission to access or edit this workspace');
        return { workspace, role };
    }
    async owner(id, user) {
        const workspace = await this.storage.read('workspace', id);
        if (!workspace || workspace.deleted)
            throw new NotFoundException('Workspace not found');
        if (workspace.owner !== user.email)
            throw new ForbiddenException('Only the owner can manage this workspace');
        return workspace;
    }
    async create(user, kind, title) {
        if (!['board', 'meeting'].includes(kind) ||
            typeof title !== 'string' ||
            !title.trim() ||
            title.trim().length > 200)
            throw new BadRequestException('Choose a workspace type and title (1–200 characters)');
        const workspace = {
            id: randomUUID(),
            kind: kind,
            title: title.trim(),
            owner: user.email,
            members: [],
            guestRole: 'none',
            createdAt: Date.now(),
        };
        await this.storage.insert('workspace', workspace.id, workspace);
        return workspace;
    }
    async list(user) {
        const all = await this.storage.list('workspace');
        const recent = await this.storage.list('recent');
        const visits = new Map(recent
            .filter((v) => v.email === user.email)
            .map((v) => [v.id, v.lastOpened]));
        const ownedAndShared = all
            .filter((w) => !w.deleted &&
            (w.owner === user.email ||
                w.members.some((m) => m.email === user.email && user.verified) ||
                (visits.has(w.id) && this.role(w, user))))
            .map((w) => ({
            ...this.summary(w, user),
            lastOpened: visits.get(w.id) || null,
        }));
        const legacy = recent
            .filter((r) => r.email === user.email && !all.some((w) => w.id === r.id))
            .map((r) => ({
            id: r.id,
            kind: r.kind || 'board',
            title: r.kind === 'meeting' ? 'Shared meeting' : 'Shared board',
            role: 'editor',
            guestRole: 'editor',
            createdAt: r.lastOpened,
            lastOpened: r.lastOpened,
            legacy: true,
        }));
        return [...ownedAndShared, ...legacy].sort((a, b) => (b.lastOpened || b.createdAt) - (a.lastOpened || a.createdAt));
    }
    summary(workspace, user) {
        const owner = user?.email === workspace.owner;
        return {
            id: workspace.id,
            kind: workspace.kind,
            title: workspace.title,
            createdAt: workspace.createdAt,
            guestRole: workspace.guestRole,
            role: this.role(workspace, user),
            ...(owner ? { members: workspace.members } : {}),
        };
    }
};
WorkspacesService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [StorageService])
], WorkspacesService);
export { WorkspacesService };
//# sourceMappingURL=workspaces.service.js.map