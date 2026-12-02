import { EventEmitter } from 'node:events';
export declare class AccessEvents extends EventEmitter {
    workspace(id: string): void;
    account(email: string): void;
    session(key: string): void;
}
