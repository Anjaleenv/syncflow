import { StorageService } from './storage.service.js';
import type { User } from './auth.service.js';
export type Role = 'owner' | 'editor' | 'viewer';
export interface Workspace {
    id: string;
    kind: 'board' | 'meeting';
    title: string;
    owner: string;
    members: {
        email: string;
        role: 'editor' | 'viewer';
    }[];
    guestRole: 'none' | 'editor' | 'viewer';
    createdAt: number;
    deleted?: boolean;
}
export declare class WorkspacesService {
    private readonly storage;
    constructor(storage: StorageService);
    role(workspace: Workspace, user: User | null): Role | null;
    access(id: string, user: User | null, edit?: boolean): Promise<{
        workspace: Workspace | null;
        role: Role;
    }>;
    owner(id: string, user: User): Promise<Workspace>;
    create(user: User, kind: unknown, title: unknown): Promise<Workspace>;
    list(user: User): Promise<({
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
        role: Role | null;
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
    summary(workspace: Workspace, user: User | null): {
        members?: {
            email: string;
            role: "editor" | "viewer";
        }[] | undefined;
        id: string;
        kind: "meeting" | "board";
        title: string;
        createdAt: number;
        guestRole: "editor" | "viewer" | "none";
        role: Role | null;
    };
}
