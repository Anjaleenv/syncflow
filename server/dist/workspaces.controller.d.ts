import { AccessEvents } from './access-events.service.js';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { StorageService } from './storage.service.js';
import { WorkspacesService } from './workspaces.service.js';
import { MailService } from './mail.service.js';
interface Invitation {
    id: string;
    workspaceId: string;
    email: string;
    role: 'editor' | 'viewer';
    expires: number;
}
export declare class WorkspacesController {
    private readonly storage;
    private readonly auth;
    private readonly spaces;
    private readonly mail;
    private readonly accessEvents;
    constructor(storage: StorageService, auth: AuthService, spaces: WorkspacesService, mail: MailService, accessEvents: AccessEvents);
    list(req: Request, res: Response): Promise<({
        lastOpened: number | null;
        members?: {
            email: string;
            role: "editor" | "viewer";
        }[] | undefined;
        id: string;
        kind: "meeting" | "board";
        title: string;
        createdAt: number;
        guestRole: "editor" | "viewer" | "none";
        role: import("./workspaces.service.js").Role | null;
    } | {
        id: string;
        kind: "meeting" | "board";
        title: string;
        role: "editor";
        guestRole: "editor";
        createdAt: number;
        lastOpened: number;
        legacy: boolean;
    })[]>;
    create(body: Record<string, unknown>, req: Request): Promise<{
        members?: {
            email: string;
            role: "editor" | "viewer";
        }[] | undefined;
        id: string;
        kind: "meeting" | "board";
        title: string;
        createdAt: number;
        guestRole: "editor" | "viewer" | "none";
        role: import("./workspaces.service.js").Role | null;
    }>;
    accept(body: Record<string, unknown>, req: Request): Promise<{
        members?: {
            email: string;
            role: "editor" | "viewer";
        }[] | undefined;
        id: string;
        kind: "meeting" | "board";
        title: string;
        createdAt: number;
        guestRole: "editor" | "viewer" | "none";
        role: import("./workspaces.service.js").Role | null;
    }>;
    get(id: string, req: Request, res: Response): Promise<{
        members?: {
            email: string;
            role: "editor" | "viewer";
        }[] | undefined;
        id: string;
        kind: "meeting" | "board";
        title: string;
        createdAt: number;
        guestRole: "editor" | "viewer" | "none";
        role: import("./workspaces.service.js").Role | null;
    } | {
        id: string;
        kind: string;
        title: string;
        role: import("./workspaces.service.js").Role;
        guestRole: string;
        legacy: boolean;
    }>;
    visit(id: string, req: Request, body: Record<string, unknown>): Promise<{
        ok: boolean;
    }>;
    update(id: string, body: Record<string, unknown>, req: Request): Promise<{
        members?: {
            email: string;
            role: "editor" | "viewer";
        }[] | undefined;
        id: string;
        kind: "meeting" | "board";
        title: string;
        createdAt: number;
        guestRole: "editor" | "viewer" | "none";
        role: import("./workspaces.service.js").Role | null;
    }>;
    remove(id: string, req: Request): Promise<{
        ok: boolean;
    }>;
    member(id: string, body: Record<string, unknown>, req: Request): Promise<{
        members?: {
            email: string;
            role: "editor" | "viewer";
        }[] | undefined;
        id: string;
        kind: "meeting" | "board";
        title: string;
        createdAt: number;
        guestRole: "editor" | "viewer" | "none";
        role: import("./workspaces.service.js").Role | null;
    }>;
    invitations(id: string, req: Request, res: Response): Promise<Invitation[]>;
    invite(id: string, body: Record<string, unknown>, req: Request): Promise<{
        url: string;
        emailSent: boolean;
        id: string;
        workspaceId: string;
        email: string;
        role: "editor" | "viewer";
        expires: number;
    }>;
    revoke(id: string, invitationId: string, req: Request): Promise<{
        ok: boolean;
    }>;
}
export {};
