import { OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
export interface ScheduledMeeting {
    id: string;
    title: string;
    date: string;
    time: string;
    createdAt: number;
    startsAt?: string;
}
export declare class StorageService implements OnModuleInit, OnApplicationShutdown {
    private readonly logger;
    private pool?;
    private sqlite?;
    onModuleInit(): Promise<void>;
    read<T>(kind: string, id: string): Promise<T | null>;
    listMeetings(): Promise<ScheduledMeeting[]>;
    write(kind: string, id: string, value: unknown, preserveExisting?: boolean): Promise<void>;
    saveMeeting(value: ScheduledMeeting): Promise<{
        id: string;
        title: string;
        date: string;
        time: string;
        createdAt: number;
        startsAt: string | undefined;
    }>;
    deleteMeeting(id: string): Promise<{
        ok: boolean;
    }>;
    onApplicationShutdown(): Promise<void>;
}
