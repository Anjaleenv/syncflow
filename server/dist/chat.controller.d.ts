import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { StorageService } from './storage.service.js';
export declare class ChatController {
    private readonly auth;
    private readonly storage;
    constructor(auth: AuthService, storage: StorageService);
    private identity;
    private profile;
    private member;
    me(req: Request, res: Response): Promise<{
        code: string;
        name: string;
        avatar: string;
    }>;
    lookup(req: Request, body: {
        code?: unknown;
    }): Promise<{
        code: string;
        name: string;
        avatar: string;
    }>;
    start(req: Request, body: {
        code?: unknown;
    }): Promise<{
        id: string;
        contact: {
            code: string;
            name: string;
            avatar: string;
        };
    }>;
    contacts(req: Request, res: Response): Promise<{
        id: string;
        contact: {
            code: string;
            name: string;
            avatar: string;
        };
    }[]>;
    history(req: Request, id: string, res: Response): Promise<{
        id: string;
        text: string;
        timestamp: number;
        mine: boolean;
    }[]>;
    send(req: Request, id: string, body: {
        text?: unknown;
        id?: unknown;
    }): Promise<{
        ok: boolean;
    }>;
}
