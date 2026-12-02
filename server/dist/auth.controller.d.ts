import { AccessEvents } from './access-events.service.js';
import type { Request, Response } from 'express';
import { StorageService } from './storage.service.js';
import { AuthService } from './auth.service.js';
import { MailService } from './mail.service.js';
export declare class AuthController {
    private readonly storage;
    private readonly auth;
    private readonly mail;
    private readonly accessEvents;
    constructor(storage: StorageService, auth: AuthService, mail: MailService, accessEvents: AccessEvents);
    private session;
    private emailToken;
    signup(body: Record<string, unknown>, req: Request, res: Response): Promise<{
        verificationSent: boolean;
        name: string;
        email: string;
        avatar: string;
        verified: boolean;
    }>;
    login(body: Record<string, unknown>, req: Request, res: Response): Promise<{
        name: string;
        email: string;
        avatar: string;
        verified: boolean;
    }>;
    me(req: Request, res: Response): Promise<{
        name: string;
        email: string;
        avatar: string;
        verified: boolean;
    }>;
    logout(req: Request, res: Response): Promise<{
        ok: boolean;
    }>;
    profile(body: Record<string, unknown>, req: Request): Promise<{
        name: string;
        email: string;
        avatar: string;
        verified: boolean;
    }>;
    password(body: Record<string, unknown>, req: Request, res: Response): Promise<{
        ok: boolean;
    }>;
    verification(req: Request): Promise<{
        message: string;
        emailSent: boolean;
    }>;
    emailStatus(req: Request, res: Response): Promise<{
        configured: boolean;
    }>;
    verify(body: Record<string, unknown>, req: Request): Promise<{
        ok: boolean;
    }>;
    forgot(body: Record<string, unknown>, req: Request): Promise<{
        message: string;
    }>;
    private consume;
    reset(body: Record<string, unknown>, req: Request): Promise<{
        ok: boolean;
    }>;
    ticket(req: Request, res: Response): Promise<{
        ticket: string;
    }>;
}
