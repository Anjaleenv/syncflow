import { AccessEvents } from '../access-events.service.js';
import { OnGatewayConnection, OnGatewayInit, OnGatewayDisconnect } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { BeforeApplicationShutdown } from '@nestjs/common';
import { AuthService } from '../auth.service.js';
import { WorkspacesService } from '../workspaces.service.js';
import { StorageService } from '../storage.service.js';
export interface ElementData {
    id: string;
    type: 'note' | 'rect' | 'circle' | 'image';
    x: number;
    y: number;
    width?: number;
    height?: number;
    content: string;
    color: string;
}
export interface ConnectorData {
    id: string;
    fromId: string;
    toId: string;
    color?: string;
}
interface CursorData {
    userId: string;
    userName: string;
    color: string;
    x: number;
    y: number;
}
interface ReactionData {
    id: string;
    userId: string;
    userName: string;
    emoji: string;
    x: number;
    y: number;
}
export interface LockData {
    elementId: string;
    userId: string;
    userName: string;
    color: string;
}
export declare class BoardGateway implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, BeforeApplicationShutdown {
    private readonly storage;
    private readonly auth;
    private readonly spaces;
    private readonly accessEvents;
    server: Server;
    constructor(storage: StorageService, auth: AuthService, spaces: WorkspacesService, accessEvents: AccessEvents);
    afterInit(): void;
    beforeApplicationShutdown(): Promise<void>;
    private boardLoads;
    private pendingBoards;
    private boardWrites;
    private participants;
    private messages;
    private loadBoard;
    private persistBoard;
    private publishParticipants;
    private leaveMeeting;
    private canSignal;
    private roomElements;
    private roomConnectors;
    private roomLocks;
    private socketUserMap;
    handleConnection(client: Socket): void;
    handleDisconnect(client: Socket): void;
    handleJoinRoom(client: Socket, data: {
        roomId: string;
        user: {
            id?: string;
            name: string;
            color: string;
        };
    }): Promise<void>;
    handleCursorMove(client: Socket, data: {
        roomId: string;
        cursor: CursorData;
    }): void;
    handleCursorHide(client: Socket, data: {
        roomId: string;
        userId: string;
    }): void;
    handleUserRename(client: Socket, data: {
        roomId: string;
        userId: string;
        newName: string;
    }): void;
    handleElementMove(client: Socket, data: {
        roomId: string;
        elementId: string;
        x: number;
        y: number;
    }): void;
    handleElementUpdate(client: Socket, data: {
        roomId: string;
        element: ElementData;
    }): void;
    handleElementDelete(client: Socket, data: {
        roomId: string;
        elementId: string;
    }): void;
    handleElementLock(client: Socket, data: {
        roomId: string;
        lock: LockData;
    }): void;
    handleElementUnlock(client: Socket, data: {
        roomId: string;
        elementId: string;
    }): void;
    handleConnectorCreate(client: Socket, data: {
        roomId: string;
        connector: ConnectorData;
    }): void;
    handleConnectorDelete(client: Socket, data: {
        roomId: string;
        connectorId: string;
    }): void;
    handleReaction(client: Socket, data: {
        roomId: string;
        reaction: ReactionData;
    }): void;
    handleJoinMeet(client: Socket, payload: {
        roomId: string;
        name?: string;
        isVideoOff?: boolean;
        isMuted?: boolean;
    }): Promise<void>;
    handleOffer(client: Socket, payload: {
        targetSocketId: string;
        offer: unknown;
    }): void;
    handleAnswer(client: Socket, payload: {
        targetSocketId: string;
        answer: unknown;
    }): void;
    handleIceCandidate(client: Socket, payload: {
        targetSocketId: string;
        candidate: unknown;
    }): void;
    handleLeaveMeet(client: Socket): void;
    handleToggleVideoStatus(client: Socket, payload: {
        isVideoOff: boolean;
        isMuted?: boolean;
    }): void;
    handleChat(client: Socket, payload: {
        text: string;
    }): {
        ok: boolean;
    };
}
export {};
