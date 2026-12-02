import { AccessEvents } from './access-events.service.js';
import type { Request, Response } from 'express';
import { StorageService } from './storage.service.js';
import type { ScheduledMeeting } from './storage.service.js';
import { AuthService } from './auth.service.js';
import { WorkspacesService } from './workspaces.service.js';
export declare class MeetingsController {
    private readonly storage;
    private readonly auth;
    private readonly spaces;
    private readonly accessEvents;
    constructor(storage: StorageService, auth: AuthService, spaces: WorkspacesService, accessEvents: AccessEvents);
    list(req: Request, res: Response): Promise<{
        title: string;
        role: import("./workspaces.service.js").Role | null;
        id: string;
        date: string;
        time: string;
        createdAt: number;
        startsAt?: string;
    }[]>;
    create(value: ScheduledMeeting, req: Request): Promise<{
        id: string;
        title: string;
        date: string;
        time: string;
        createdAt: number;
        startsAt: string | undefined;
    }>;
    delete(id: string, req: Request): Promise<{
        ok: boolean;
    }>;
}
