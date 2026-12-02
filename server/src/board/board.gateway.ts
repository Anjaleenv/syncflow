import { AccessEvents } from '../access-events.service.js';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayInit,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { BeforeApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuthService, tokenHash } from '../auth.service.js';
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

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class BoardGateway
  implements
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnGatewayInit,
    BeforeApplicationShutdown
{
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly storage: StorageService,
    private readonly auth: AuthService,
    private readonly spaces: WorkspacesService,
    private readonly accessEvents: AccessEvents,
  ) {}

  afterInit() {
    const disconnect = (client: Socket) => {
      client.emit('access:changed', {
        message: 'Access changed. Reopen the workspace to continue.',
      });
      client.disconnect(true);
    };
    this.accessEvents.on('workspace', (id: string) => {
      for (const client of this.server.sockets.sockets.values()) {
        if (client.rooms.has(id) || client.data.meetingRoom === id)
          disconnect(client);
      }
    });
    this.accessEvents.on('account', (email: string) => {
      for (const client of this.server.sockets.sockets.values())
        if (client.data.account?.email === email) disconnect(client);
    });
    this.accessEvents.on('session', (key: string) => {
      for (const client of this.server.sockets.sockets.values())
        if (client.data.sessionKey === key) disconnect(client);
    });
    // Reject messages to rooms this socket has not joined and malformed board payloads.
    this.server.use(async (socket, next) => {
      try {
        if (socket.handshake.auth?.ticket) {
          const ticket = await this.storage.take<{
            sessionKey: string;
            expires: number;
          }>('socket-ticket', tokenHash(String(socket.handshake.auth.ticket)));
          if (
            !ticket ||
            ticket.expires < Date.now() ||
            !(await this.auth.fromSession(ticket.sessionKey))
          )
            return next(new Error('Please log in again'));
          socket.data.sessionKey = ticket.sessionKey;
          socket.data.account = await this.auth.fromSession(ticket.sessionKey);
        }
      } catch {
        return next(new Error('Authentication unavailable'));
      }
      // Periodically recheck idle readers too, including changes made by another backend process.
      const checkAccess = setInterval(() => {
        void (async () => {
          const user = socket.data.sessionKey
            ? await this.auth.fromSession(socket.data.sessionKey)
            : null;
          if (socket.data.sessionKey && !user)
            throw new Error('Session expired');
          for (const room of socket.rooms) {
            if (room === socket.id) continue;
            await this.spaces.access(
              room.startsWith('meet:') ? room.slice(5) : room,
              user,
            );
          }
        })().catch(() => disconnect(socket));
      }, 15_000);
      checkAccess.unref();
      socket.on('disconnect', () => clearInterval(checkAccess));
      // Serialize permission reads with delivery, preserving packet order.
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
            const roomId =
              joining || data?.roomId ? data?.roomId : socket.data.meetingRoom;
            if (typeof roomId === 'string' && event !== 'leave-meet') {
              const edit =
                event.startsWith('element:') || event.startsWith('connector:');
              await this.spaces.access(roomId, user, edit);
            }
            proceed();
          })
          .catch(() => {
            socket.emit('access:denied', {
              message:
                'Access denied or session expired. Check your workspace invitation and log in again.',
            });
            // Disconnect drops existing private-room subscriptions after permission/session revocation.
            socket.disconnect(true);
          });
      });
      socket.use(([event, data], proceed) => {
        if (
          event.startsWith('element:') ||
          event.startsWith('connector:') ||
          event.startsWith('cursor:') ||
          event === 'reaction:send' ||
          event === 'user:rename'
        ) {
          if (
            !data ||
            typeof data.roomId !== 'string' ||
            !socket.rooms.has(data.roomId)
          )
            return;
          if (
            event === 'element:update' &&
            (!data.element ||
              typeof data.element.id !== 'string' ||
              !['note', 'rect', 'circle', 'image'].includes(
                data.element.type,
              ) ||
              !Number.isFinite(data.element.x) ||
              !Number.isFinite(data.element.y))
          )
            return;
          if (
            event === 'element:move' &&
            (!Number.isFinite(data.x) || !Number.isFinite(data.y))
          )
            return;
          if (
            event === 'connector:create' &&
            (!data.connector ||
              typeof data.connector.id !== 'string' ||
              typeof data.connector.fromId !== 'string' ||
              typeof data.connector.toId !== 'string')
          )
            return;
          if (
            event === 'element:lock' &&
            (!data.lock || typeof data.lock.elementId !== 'string')
          )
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

  private boardLoads = new Map<string, Promise<void>>();
  private pendingBoards = new Map<
    string,
    { elements: ElementData[]; connectors: ConnectorData[] }
  >();
  private boardWrites = new Map<string, Promise<void>>();
  private participants = new Map<
    string,
    Map<
      string,
      { id: string; name: string; isVideoOff: boolean; isMuted: boolean }
    >
  >();
  private messages = new Map<
    string,
    {
      id: string;
      sender: string;
      senderId: string;
      text: string;
      timestamp: number;
    }[]
  >();

  private loadBoard(roomId: string) {
    if (!this.boardLoads.has(roomId)) {
      const loading = this.storage
        .read<{ elements: ElementData[]; connectors: ConnectorData[] }>(
          'board',
          roomId,
        )
        .then((board) => {
          this.roomElements.set(
            roomId,
            new Map(
              (board?.elements || []).map((element) => [element.id, element]),
            ),
          );
          this.roomConnectors.set(
            roomId,
            new Map(
              (board?.connectors || []).map((connector) => [
                connector.id,
                connector,
              ]),
            ),
          );
        })
        .catch((error) => {
          this.boardLoads.delete(roomId);
          throw error;
        });
      this.boardLoads.set(roomId, loading);
    }
    return this.boardLoads.get(roomId)!;
  }

  private persistBoard(roomId: string) {
    // Keep the latest complete snapshot while a database write is in flight.
    this.pendingBoards.set(
      roomId,
      JSON.parse(
        JSON.stringify({
          elements: [...(this.roomElements.get(roomId)?.values() || [])],
          connectors: [...(this.roomConnectors.get(roomId)?.values() || [])],
        }),
      ),
    );
    if (this.boardWrites.has(roomId)) return;
    const write = Promise.resolve().then(async () => {
      while (this.pendingBoards.has(roomId)) {
        const snapshot = this.pendingBoards.get(roomId)!;
        this.pendingBoards.delete(roomId);
        try {
          await this.storage.write('board', roomId, snapshot);
        } catch {
          this.server.to(roomId).emit('board:error', {
            message:
              'Board could not be saved. Keep this tab open and export a backup.',
          });
        }
      }
      this.boardWrites.delete(roomId);
    });
    this.boardWrites.set(roomId, write);
  }

  private publishParticipants(roomId: string) {
    this.server
      .to(`meet:${roomId}`)
      .emit('room:participants', [
        ...(this.participants.get(roomId)?.values() || []),
      ]);
  }

  private leaveMeeting(client: Socket) {
    const roomId = client.data.meetingRoom as string | undefined;
    if (!roomId) return;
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

  private canSignal(client: Socket, target: string) {
    const room = client.data.meetingRoom as string | undefined;
    return room && this.participants.get(room)?.has(target);
  }

  // In-memory stores
  private roomElements: Map<string, Map<string, ElementData>> = new Map();
  private roomConnectors: Map<string, Map<string, ConnectorData>> = new Map();
  // roomId -> Map<elementId, LockData>
  private roomLocks: Map<string, Map<string, LockData>> = new Map();
  // socketId -> { roomId, userId }
  private socketUserMap: Map<string, { roomId: string; userId: string }> =
    new Map();

  handleConnection(client: Socket) {
    console.log(`⚡ Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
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

  @SubscribeMessage('room:join')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      roomId: string;
      user: { id?: string; name: string; color: string };
    },
  ) {
    if (
      !data ||
      typeof data.roomId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(data.roomId) ||
      !data.user
    )
      return;
    try {
      await this.spaces.access(data.roomId, client.data.account || null);
      await this.loadBoard(data.roomId);
    } catch {
      client.emit('board:error', {
        message: 'Board could not be loaded. Reconnect to try again.',
      });
      return;
    }
    if (!client.connected) return;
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

    const existingElements = Array.from(
      this.roomElements.get(data.roomId)!.values(),
    );
    const existingConnectors = Array.from(
      this.roomConnectors.get(data.roomId)!.values(),
    );
    const existingLocks = Array.from(this.roomLocks.get(data.roomId)!.values());

    const access = await this.spaces.access(
      data.roomId,
      client.data.account || null,
    );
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

  @SubscribeMessage('cursor:move')
  handleCursorMove(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; cursor: CursorData },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    client.to(data.roomId).emit('cursor:update', data.cursor);
  }

  @SubscribeMessage('cursor:hide')
  handleCursorHide(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; userId: string },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    client.to(data.roomId).emit('cursor:remove', { userId: data.userId });
  }

  @SubscribeMessage('user:rename')
  handleUserRename(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; userId: string; newName: string },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    client.to(data.roomId).emit('user:renamed', {
      userId: data.userId,
      newName: data.newName,
    });
  }

  @SubscribeMessage('element:move')
  handleElementMove(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: { roomId: string; elementId: string; x: number; y: number },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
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

  @SubscribeMessage('element:update')
  handleElementUpdate(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; element: ElementData },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    const room = this.roomElements.get(data.roomId);
    if (room) {
      room.set(data.element.id, data.element);
    }
    client.to(data.roomId).emit('element:sync', data.element);
    this.persistBoard(data.roomId);
  }

  @SubscribeMessage('element:delete')
  handleElementDelete(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; elementId: string },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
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

  // Lock and Unlock Handlers
  @SubscribeMessage('element:lock')
  handleElementLock(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; lock: LockData },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    const lockRoom = this.roomLocks.get(data.roomId);
    if (lockRoom) {
      lockRoom.set(data.lock.elementId, data.lock);
    }
    client.to(data.roomId).emit('element:locked', data.lock);
  }

  @SubscribeMessage('element:unlock')
  handleElementUnlock(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; elementId: string },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    const lockRoom = this.roomLocks.get(data.roomId);
    if (lockRoom) {
      lockRoom.delete(data.elementId);
    }
    client
      .to(data.roomId)
      .emit('element:unlocked', { elementId: data.elementId });
  }

  // Connectors
  @SubscribeMessage('connector:create')
  handleConnectorCreate(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; connector: ConnectorData },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    const connRoom = this.roomConnectors.get(data.roomId);
    if (connRoom) {
      connRoom.set(data.connector.id, data.connector);
    }
    this.server.to(data.roomId).emit('connector:sync', data.connector);
    this.persistBoard(data.roomId);
  }

  @SubscribeMessage('connector:delete')
  handleConnectorDelete(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; connectorId: string },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    const connRoom = this.roomConnectors.get(data.roomId);
    if (connRoom) {
      connRoom.delete(data.connectorId);
    }
    client.to(data.roomId).emit('connector:removed', data.connectorId);
    this.persistBoard(data.roomId);
  }

  @SubscribeMessage('reaction:send')
  handleReaction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; reaction: ReactionData },
  ) {
    if (!data || !client.rooms.has(data.roomId)) return;
    this.server.to(data.roomId).emit('reaction:burst', data.reaction);
  }

  @SubscribeMessage('join-meet')
  async handleJoinMeet(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      roomId: string;
      name?: string;
      isVideoOff?: boolean;
      isMuted?: boolean;
    },
  ) {
    if (
      !payload ||
      typeof payload.roomId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(payload.roomId)
    )
      return;
    if (client.data.meetingRoom === payload.roomId) {
      this.publishParticipants(payload.roomId);
      return;
    }
    this.leaveMeeting(client);
    const roomId = payload.roomId;
    const participant = {
      id: client.id,
      name:
        String(payload.name || 'Guest')
          .trim()
          .slice(0, 80) || 'Guest',
      isVideoOff: !!payload.isVideoOff,
      isMuted: !!payload.isMuted,
    };
    if (!this.participants.has(roomId))
      this.participants.set(roomId, new Map());
    this.participants.get(roomId)!.set(client.id, participant);
    client.data.meetingRoom = roomId;
    await client.join(`meet:${roomId}`);
    client.emit('chat:history', this.messages.get(roomId) || []);
    this.publishParticipants(roomId);
    client
      .to(`meet:${roomId}`)
      .emit('user-joined-meet', { callerId: client.id, peerId: client.id });
  }

  @SubscribeMessage('signal-offer')
  handleOffer(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { targetSocketId: string; offer: unknown },
  ) {
    if (payload && this.canSignal(client, payload.targetSocketId))
      client
        .to(payload.targetSocketId)
        .emit('signal-offer', { callerId: client.id, offer: payload.offer });
  }

  @SubscribeMessage('signal-answer')
  handleAnswer(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { targetSocketId: string; answer: unknown },
  ) {
    if (payload && this.canSignal(client, payload.targetSocketId))
      client
        .to(payload.targetSocketId)
        .emit('signal-answer', { callerId: client.id, answer: payload.answer });
  }

  @SubscribeMessage('signal-ice-candidate')
  handleIceCandidate(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { targetSocketId: string; candidate: unknown },
  ) {
    if (payload && this.canSignal(client, payload.targetSocketId))
      client.to(payload.targetSocketId).emit('signal-ice-candidate', {
        callerId: client.id,
        candidate: payload.candidate,
      });
  }

  @SubscribeMessage('leave-meet')
  handleLeaveMeet(@ConnectedSocket() client: Socket) {
    this.leaveMeeting(client);
  }

  @SubscribeMessage('toggle-video-status')
  handleToggleVideoStatus(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { isVideoOff: boolean; isMuted?: boolean },
  ) {
    const roomId = client.data.meetingRoom as string | undefined;
    const participant = roomId && this.participants.get(roomId)?.get(client.id);
    if (!participant || !payload) return;
    participant.isVideoOff = !!payload.isVideoOff;
    if (typeof payload.isMuted === 'boolean')
      participant.isMuted = payload.isMuted;
    this.publishParticipants(roomId as string);
  }

  @SubscribeMessage('chat:message')
  handleChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { text: string },
  ) {
    const roomId = client.data.meetingRoom as string | undefined;
    const participant = roomId && this.participants.get(roomId)?.get(client.id);
    if (!participant || typeof payload?.text !== 'string') return { ok: false };
    const text = payload.text.trim().slice(0, 2000);
    if (!text) return { ok: false };
    const message = {
      id: randomUUID(),
      sender: participant.name,
      senderId: client.id,
      text,
      timestamp: Date.now(),
    };
    const history = this.messages.get(roomId as string) || [];
    history.push(message);
    this.messages.set(roomId as string, history.slice(-100));
    this.server.to(`meet:${roomId}`).emit('chat:message', message);
    return { ok: true };
  }
}
