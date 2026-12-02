var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { AccessEvents } from '../access-events.service.js';
import { WebSocketGateway, WebSocketServer, SubscribeMessage, ConnectedSocket, MessageBody, } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { randomUUID } from 'node:crypto';
import { AuthService, tokenHash } from '../auth.service.js';
import { WorkspacesService } from '../workspaces.service.js';
import { StorageService } from '../storage.service.js';
let BoardGateway = class BoardGateway {
    storage;
    auth;
    spaces;
    accessEvents;
    server;
    constructor(storage, auth, spaces, accessEvents) {
        this.storage = storage;
        this.auth = auth;
        this.spaces = spaces;
        this.accessEvents = accessEvents;
    }
    afterInit() {
        const disconnect = (client) => {
            client.emit('access:changed', {
                message: 'Access changed. Reopen the workspace to continue.',
            });
            client.disconnect(true);
        };
        this.accessEvents.on('workspace', (id) => {
            for (const client of this.server.sockets.sockets.values()) {
                if (client.rooms.has(id) || client.data.meetingRoom === id)
                    disconnect(client);
            }
        });
        this.accessEvents.on('account', (email) => {
            for (const client of this.server.sockets.sockets.values())
                if (client.data.account?.email === email)
                    disconnect(client);
        });
        this.accessEvents.on('session', (key) => {
            for (const client of this.server.sockets.sockets.values())
                if (client.data.sessionKey === key)
                    disconnect(client);
        });
        this.server.use(async (socket, next) => {
            try {
                if (socket.handshake.auth?.ticket) {
                    const ticket = await this.storage.take('socket-ticket', tokenHash(String(socket.handshake.auth.ticket)));
                    if (!ticket ||
                        ticket.expires < Date.now() ||
                        !(await this.auth.fromSession(ticket.sessionKey)))
                        return next(new Error('Please log in again'));
                    socket.data.sessionKey = ticket.sessionKey;
                    socket.data.account = await this.auth.fromSession(ticket.sessionKey);
                }
            }
            catch {
                return next(new Error('Authentication unavailable'));
            }
            const checkAccess = setInterval(() => {
                void (async () => {
                    const user = socket.data.sessionKey
                        ? await this.auth.fromSession(socket.data.sessionKey)
                        : null;
                    if (socket.data.sessionKey && !user)
                        throw new Error('Session expired');
                    for (const room of socket.rooms) {
                        if (room === socket.id)
                            continue;
                        await this.spaces.access(room.startsWith('meet:') ? room.slice(5) : room, user);
                    }
                })().catch(() => disconnect(socket));
            }, 15_000);
            checkAccess.unref();
            socket.on('disconnect', () => clearInterval(checkAccess));
            let queue = Promise.resolve();
            socket.use(([event, data], proceed) => {
                queue = queue
                    .then(async () => {
                    const user = socket.data.sessionKey
                        ? await this.auth.fromSession(socket.data.sessionKey)
                        : null;
                    if (socket.data.sessionKey && !user)
                        throw new Error('Your session expired. Log in again.');
                    socket.data.account = user;
                    const joining = event === 'room:join' || event === 'join-meet';
                    const roomId = joining || data?.roomId ? data?.roomId : socket.data.meetingRoom;
                    if (typeof roomId === 'string' && event !== 'leave-meet') {
                        const edit = event.startsWith('element:') || event.startsWith('connector:');
                        await this.spaces.access(roomId, user, edit);
                    }
                    proceed();
                })
                    .catch(() => {
                    socket.emit('access:denied', {
                        message: 'Access denied or session expired. Check your workspace invitation and log in again.',
                    });
                    socket.disconnect(true);
                });
            });
            socket.use(([event, data], proceed) => {
                if (event.startsWith('element:') ||
                    event.startsWith('connector:') ||
                    event.startsWith('cursor:') ||
                    event === 'reaction:send' ||
                    event === 'user:rename') {
                    if (!data ||
                        typeof data.roomId !== 'string' ||
                        !socket.rooms.has(data.roomId))
                        return;
                    if (event === 'element:update' &&
                        (!data.element ||
                            typeof data.element.id !== 'string' ||
                            !['note', 'rect', 'circle', 'image'].includes(data.element.type) ||
                            !Number.isFinite(data.element.x) ||
                            !Number.isFinite(data.element.y)))
                        return;
                    if (event === 'element:move' &&
                        (!Number.isFinite(data.x) || !Number.isFinite(data.y)))
                        return;
                    if (event === 'connector:create' &&
                        (!data.connector ||
                            typeof data.connector.id !== 'string' ||
                            typeof data.connector.fromId !== 'string' ||
                            typeof data.connector.toId !== 'string'))
                        return;
                    if (event === 'element:lock' &&
                        (!data.lock || typeof data.lock.elementId !== 'string'))
                        return;
                }
                proceed();
            });
            next();
        });
    }
    async beforeApplicationShutdown() {
        await Promise.all(this.boardWrites.values());
    }
    boardLoads = new Map();
    pendingBoards = new Map();
    boardWrites = new Map();
    participants = new Map();
    messages = new Map();
    loadBoard(roomId) {
        if (!this.boardLoads.has(roomId)) {
            const loading = this.storage
                .read('board', roomId)
                .then((board) => {
                this.roomElements.set(roomId, new Map((board?.elements || []).map((element) => [element.id, element])));
                this.roomConnectors.set(roomId, new Map((board?.connectors || []).map((connector) => [
                    connector.id,
                    connector,
                ])));
            })
                .catch((error) => {
                this.boardLoads.delete(roomId);
                throw error;
            });
            this.boardLoads.set(roomId, loading);
        }
        return this.boardLoads.get(roomId);
    }
    persistBoard(roomId) {
        this.pendingBoards.set(roomId, JSON.parse(JSON.stringify({
            elements: [...(this.roomElements.get(roomId)?.values() || [])],
            connectors: [...(this.roomConnectors.get(roomId)?.values() || [])],
        })));
        if (this.boardWrites.has(roomId))
            return;
        const write = Promise.resolve().then(async () => {
            while (this.pendingBoards.has(roomId)) {
                const snapshot = this.pendingBoards.get(roomId);
                this.pendingBoards.delete(roomId);
                try {
                    await this.storage.write('board', roomId, snapshot);
                }
                catch {
                    this.server.to(roomId).emit('board:error', {
                        message: 'Board could not be saved. Keep this tab open and export a backup.',
                    });
                }
            }
            this.boardWrites.delete(roomId);
        });
        this.boardWrites.set(roomId, write);
    }
    publishParticipants(roomId) {
        this.server
            .to(`meet:${roomId}`)
            .emit('room:participants', [
            ...(this.participants.get(roomId)?.values() || []),
        ]);
    }
    leaveMeeting(client) {
        const roomId = client.data.meetingRoom;
        if (!roomId)
            return;
        this.participants.get(roomId)?.delete(client.id);
        void client.leave(`meet:${roomId}`);
        client.to(`meet:${roomId}`).emit('user-left-meet', { callerId: client.id });
        delete client.data.meetingRoom;
        this.publishParticipants(roomId);
        if (!this.participants.get(roomId)?.size) {
            this.participants.delete(roomId);
            this.messages.delete(roomId);
        }
    }
    canSignal(client, target) {
        const room = client.data.meetingRoom;
        return room && this.participants.get(room)?.has(target);
    }
    roomElements = new Map();
    roomConnectors = new Map();
    roomLocks = new Map();
    socketUserMap = new Map();
    handleConnection(client) {
        console.log(`⚡ Client connected: ${client.id}`);
    }
    handleDisconnect(client) {
        this.leaveMeeting(client);
        const meta = this.socketUserMap.get(client.id);
        if (meta) {
            const roomLockMap = this.roomLocks.get(meta.roomId);
            if (roomLockMap) {
                for (const [elementId, lock] of roomLockMap.entries()) {
                    if (lock.userId === meta.userId) {
                        roomLockMap.delete(elementId);
                        this.server.to(meta.roomId).emit('element:unlocked', { elementId });
                    }
                }
            }
            this.socketUserMap.delete(client.id);
        }
        if (meta) {
            this.server
                .to(meta.roomId)
                .emit('cursor:remove', { userId: meta.userId });
            this.server.to(meta.roomId).emit('user:left', { socketId: client.id });
        }
    }
    async handleJoinRoom(client, data) {
        if (!data ||
            typeof data.roomId !== 'string' ||
            !/^[a-zA-Z0-9_-]{1,100}$/.test(data.roomId) ||
            !data.user)
            return;
        try {
            await this.spaces.access(data.roomId, client.data.account || null);
            await this.loadBoard(data.roomId);
        }
        catch {
            client.emit('board:error', {
                message: 'Board could not be loaded. Reconnect to try again.',
            });
            return;
        }
        if (!client.connected)
            return;
        const previous = this.socketUserMap.get(client.id);
        if (previous && previous.roomId !== data.roomId)
            await client.leave(previous.roomId);
        await client.join(data.roomId);
        if (data.user.id) {
            this.socketUserMap.set(client.id, {
                roomId: data.roomId,
                userId: data.user.id,
            });
        }
        if (!this.roomElements.has(data.roomId)) {
            this.roomElements.set(data.roomId, new Map());
        }
        if (!this.roomConnectors.has(data.roomId)) {
            this.roomConnectors.set(data.roomId, new Map());
        }
        if (!this.roomLocks.has(data.roomId)) {
            this.roomLocks.set(data.roomId, new Map());
        }
        const existingElements = Array.from(this.roomElements.get(data.roomId).values());
        const existingConnectors = Array.from(this.roomConnectors.get(data.roomId).values());
        const existingLocks = Array.from(this.roomLocks.get(data.roomId).values());
        const access = await this.spaces.access(data.roomId, client.data.account || null);
        client.emit('room:init', {
            role: access.role,
            elements: existingElements,
            connectors: existingConnectors,
            locks: existingLocks,
        });
        client.to(data.roomId).emit('user:joined', {
            socketId: client.id,
            user: data.user,
        });
    }
    handleCursorMove(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        client.to(data.roomId).emit('cursor:update', data.cursor);
    }
    handleCursorHide(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        client.to(data.roomId).emit('cursor:remove', { userId: data.userId });
    }
    handleUserRename(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        client.to(data.roomId).emit('user:renamed', {
            userId: data.userId,
            newName: data.newName,
        });
    }
    handleElementMove(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        const room = this.roomElements.get(data.roomId);
        if (room) {
            const existing = room.get(data.elementId);
            if (existing) {
                existing.x = data.x;
                existing.y = data.y;
            }
        }
        client.to(data.roomId).emit('element:moved', {
            elementId: data.elementId,
            x: data.x,
            y: data.y,
        });
        this.persistBoard(data.roomId);
    }
    handleElementUpdate(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        const room = this.roomElements.get(data.roomId);
        if (room) {
            room.set(data.element.id, data.element);
        }
        client.to(data.roomId).emit('element:sync', data.element);
        this.persistBoard(data.roomId);
    }
    handleElementDelete(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        const room = this.roomElements.get(data.roomId);
        if (room) {
            room.delete(data.elementId);
        }
        const connRoom = this.roomConnectors.get(data.roomId);
        if (connRoom) {
            for (const [connId, conn] of connRoom.entries()) {
                if (conn.fromId === data.elementId || conn.toId === data.elementId) {
                    connRoom.delete(connId);
                    this.server.to(data.roomId).emit('connector:removed', connId);
                }
            }
        }
        const lockRoom = this.roomLocks.get(data.roomId);
        if (lockRoom) {
            lockRoom.delete(data.elementId);
            this.server
                .to(data.roomId)
                .emit('element:unlocked', { elementId: data.elementId });
        }
        client.to(data.roomId).emit('element:removed', data.elementId);
        this.persistBoard(data.roomId);
    }
    handleElementLock(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        const lockRoom = this.roomLocks.get(data.roomId);
        if (lockRoom) {
            lockRoom.set(data.lock.elementId, data.lock);
        }
        client.to(data.roomId).emit('element:locked', data.lock);
    }
    handleElementUnlock(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        const lockRoom = this.roomLocks.get(data.roomId);
        if (lockRoom) {
            lockRoom.delete(data.elementId);
        }
        client
            .to(data.roomId)
            .emit('element:unlocked', { elementId: data.elementId });
    }
    handleConnectorCreate(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        const connRoom = this.roomConnectors.get(data.roomId);
        if (connRoom) {
            connRoom.set(data.connector.id, data.connector);
        }
        this.server.to(data.roomId).emit('connector:sync', data.connector);
        this.persistBoard(data.roomId);
    }
    handleConnectorDelete(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        const connRoom = this.roomConnectors.get(data.roomId);
        if (connRoom) {
            connRoom.delete(data.connectorId);
        }
        client.to(data.roomId).emit('connector:removed', data.connectorId);
        this.persistBoard(data.roomId);
    }
    handleReaction(client, data) {
        if (!data || !client.rooms.has(data.roomId))
            return;
        this.server.to(data.roomId).emit('reaction:burst', data.reaction);
    }
    async handleJoinMeet(client, payload) {
        if (!payload ||
            typeof payload.roomId !== 'string' ||
            !/^[a-zA-Z0-9_-]{1,100}$/.test(payload.roomId))
            return;
        if (client.data.meetingRoom === payload.roomId) {
            this.publishParticipants(payload.roomId);
            return;
        }
        this.leaveMeeting(client);
        const roomId = payload.roomId;
        const participant = {
            id: client.id,
            name: String(payload.name || 'Guest')
                .trim()
                .slice(0, 80) || 'Guest',
            isVideoOff: !!payload.isVideoOff,
            isMuted: !!payload.isMuted,
        };
        if (!this.participants.has(roomId))
            this.participants.set(roomId, new Map());
        this.participants.get(roomId).set(client.id, participant);
        client.data.meetingRoom = roomId;
        await client.join(`meet:${roomId}`);
        client.emit('chat:history', this.messages.get(roomId) || []);
        this.publishParticipants(roomId);
        client
            .to(`meet:${roomId}`)
            .emit('user-joined-meet', { callerId: client.id, peerId: client.id });
    }
    handleOffer(client, payload) {
        if (payload && this.canSignal(client, payload.targetSocketId))
            client
                .to(payload.targetSocketId)
                .emit('signal-offer', { callerId: client.id, offer: payload.offer });
    }
    handleAnswer(client, payload) {
        if (payload && this.canSignal(client, payload.targetSocketId))
            client
                .to(payload.targetSocketId)
                .emit('signal-answer', { callerId: client.id, answer: payload.answer });
    }
    handleIceCandidate(client, payload) {
        if (payload && this.canSignal(client, payload.targetSocketId))
            client.to(payload.targetSocketId).emit('signal-ice-candidate', {
                callerId: client.id,
                candidate: payload.candidate,
            });
    }
    handleLeaveMeet(client) {
        this.leaveMeeting(client);
    }
    handleToggleVideoStatus(client, payload) {
        const roomId = client.data.meetingRoom;
        const participant = roomId && this.participants.get(roomId)?.get(client.id);
        if (!participant || !payload)
            return;
        participant.isVideoOff = !!payload.isVideoOff;
        if (typeof payload.isMuted === 'boolean')
            participant.isMuted = payload.isMuted;
        this.publishParticipants(roomId);
    }
    handleChat(client, payload) {
        const roomId = client.data.meetingRoom;
        const participant = roomId && this.participants.get(roomId)?.get(client.id);
        if (!participant || typeof payload?.text !== 'string')
            return { ok: false };
        const text = payload.text.trim().slice(0, 2000);
        if (!text)
            return { ok: false };
        const message = {
            id: randomUUID(),
            sender: participant.name,
            senderId: client.id,
            text,
            timestamp: Date.now(),
        };
        const history = this.messages.get(roomId) || [];
        history.push(message);
        this.messages.set(roomId, history.slice(-100));
        this.server.to(`meet:${roomId}`).emit('chat:message', message);
        return { ok: true };
    }
};
__decorate([
    WebSocketServer(),
    __metadata("design:type", Server)
], BoardGateway.prototype, "server", void 0);
__decorate([
    SubscribeMessage('room:join'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", Promise)
], BoardGateway.prototype, "handleJoinRoom", null);
__decorate([
    SubscribeMessage('cursor:move'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleCursorMove", null);
__decorate([
    SubscribeMessage('cursor:hide'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleCursorHide", null);
__decorate([
    SubscribeMessage('user:rename'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleUserRename", null);
__decorate([
    SubscribeMessage('element:move'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleElementMove", null);
__decorate([
    SubscribeMessage('element:update'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleElementUpdate", null);
__decorate([
    SubscribeMessage('element:delete'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleElementDelete", null);
__decorate([
    SubscribeMessage('element:lock'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleElementLock", null);
__decorate([
    SubscribeMessage('element:unlock'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleElementUnlock", null);
__decorate([
    SubscribeMessage('connector:create'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleConnectorCreate", null);
__decorate([
    SubscribeMessage('connector:delete'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleConnectorDelete", null);
__decorate([
    SubscribeMessage('reaction:send'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleReaction", null);
__decorate([
    SubscribeMessage('join-meet'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", Promise)
], BoardGateway.prototype, "handleJoinMeet", null);
__decorate([
    SubscribeMessage('signal-offer'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleOffer", null);
__decorate([
    SubscribeMessage('signal-answer'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleAnswer", null);
__decorate([
    SubscribeMessage('signal-ice-candidate'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleIceCandidate", null);
__decorate([
    SubscribeMessage('leave-meet'),
    __param(0, ConnectedSocket()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleLeaveMeet", null);
__decorate([
    SubscribeMessage('toggle-video-status'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleToggleVideoStatus", null);
__decorate([
    SubscribeMessage('chat:message'),
    __param(0, ConnectedSocket()),
    __param(1, MessageBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Socket, Object]),
    __metadata("design:returntype", void 0)
], BoardGateway.prototype, "handleChat", null);
BoardGateway = __decorate([
    WebSocketGateway({
        cors: {
            origin: '*',
        },
    }),
    __metadata("design:paramtypes", [StorageService,
        AuthService,
        WorkspacesService,
        AccessEvents])
], BoardGateway);
export { BoardGateway };
//# sourceMappingURL=board.gateway.js.map