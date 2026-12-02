import type { Request } from 'express';
import { StorageService } from './storage.service.js';
export interface User {
    name: string;
    email: string;
    salt: string;
    hash: string;
    avatar?: string;
    verified?: boolean;
    authVersion?: number;
}
export interface Session {
    email: string;
    expires: number;
    authVersion?: number;
}
export declare const tokenHash: (token: string) => string;
export declare const newToken: () => string;
export declare function emailAddress(value: unknown): string;
export declare function passwordValue(value: unknown): string;
export declare function passwordHash(password: string): Promise<{
    salt: string;
    hash: string;
}>;
export declare function matchesPassword(user: User | null, password: string): Promise<boolean>;
export declare class AuthService {
    private readonly storage;
    private attempts;
    constructor(storage: StorageService);
    mutation(req: Request, limit?: number, identity?: string): void;
    sessionKey(req: Request): string;
    fromSession(key: string): Promise<User | null>;
    optional(req: Request): Promise<User | null>;
    require(req: Request): Promise<User>;
    publicUser(user: User): {
        name: string;
        email: string;
        avatar: string;
        verified: boolean;
    };
    verified(user: User): void;
}
