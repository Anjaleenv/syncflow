import { StorageService } from './storage.service.js';
import type { ScheduledMeeting } from './storage.service.js';
export declare class MeetingsController {
    private readonly storage;
    constructor(storage: StorageService);
    list(): Promise<ScheduledMeeting[]>;
    create(meeting: ScheduledMeeting): Promise<{
        id: string;
        title: string;
        date: string;
        time: string;
        createdAt: number;
        startsAt: string | undefined;
    }>;
    delete(id: string): Promise<{
        ok: boolean;
    }>;
}
