import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { AuthService, tokenHash, type User } from './auth.service.js';
import { StorageService } from './storage.service.js';
interface Identity {
  code: string;
  email: string;
}
interface Conversation {
  id: string;
  members: string[];
  createdAt: number;
}
interface Message {
  id: string;
  conversationId: string;
  sender: string;
  text: string;
  timestamp: number;
}
@Controller('chat')
export class ChatController {
  constructor(
    private readonly auth: AuthService,
    private readonly storage: StorageService,
  ) {}
  private async identity(user: User) {
    const existing = await this.storage.read<Identity>(
      'chat-identity',
      user.email,
    );
    if (existing) return existing;
    const identity = {
      email: user.email,
      code: randomBytes(10).toString('hex').toUpperCase(),
    };
    await this.storage.insert('chat-identity', user.email, identity);
    return (await this.storage.read<Identity>('chat-identity', user.email))!;
  }
  private async profile(email: string) {
    const user = await this.storage.read<User>('user', email);
    if (!user) throw new NotFoundException('Contact no longer available');
    const identity = await this.identity(user);
    return { code: identity.code, name: user.name, avatar: user.avatar || '' };
  }
  private async member(req: Request, id: string) {
    const user = await this.auth.require(req);
    const conversation = await this.storage.read<Conversation>(
      'direct-chat',
      id,
    );
    if (!conversation?.members.includes(user.email))
      throw new NotFoundException('Chat not found');
    return { user, conversation };
  }
  @Get('me')
  async me(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    return this.profile((await this.auth.require(req)).email);
  }
  @Post('lookup')
  async lookup(@Req() req: Request, @Body() body: { code?: unknown }) {
    const user = await this.auth.require(req);
    this.auth.mutation(req, 30, user.email);
    const code =
      typeof body.code === 'string'
        ? body.code.replace(/[\s-]/g, '').toUpperCase()
        : '';
    if (!/^[A-F0-9]{20}$/.test(code))
      throw new BadRequestException('Enter a valid chat code');
    const identity = (await this.storage.list<Identity>('chat-identity')).find(
      (item) => item.code === code,
    );
    if (!identity)
      throw new NotFoundException('No profile found for this code');
    if (identity.email === user.email)
      throw new BadRequestException(
        'This is your own code. Share it with a friend.',
      );
    return { ...(await this.profile(identity.email)) };
  }
  @Post('conversations')
  async start(@Req() req: Request, @Body() body: { code?: unknown }) {
    const user = await this.auth.require(req);
    const profile = await this.lookup(req, body);
    const identity = (await this.storage.list<Identity>('chat-identity')).find(
      (item) => item.code === profile.code,
    )!;
    const members = [user.email, identity.email].sort();
    const id = tokenHash(JSON.stringify(members));
    await this.storage.insert('direct-chat', id, {
      id,
      members,
      createdAt: Date.now(),
    });
    return { id, contact: profile };
  }
  @Get('conversations')
  async contacts(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    const user = await this.auth.require(req);
    const conversations = (
      await this.storage.list<Conversation>('direct-chat')
    ).filter((item) => item.members.includes(user.email));
    return Promise.all(
      conversations.map(async (item) => ({
        id: item.id,
        contact: await this.profile(
          item.members.find((email) => email !== user.email)!,
        ),
      })),
    );
  }
  @Get('conversations/:id/messages')
  async history(
    @Req() req: Request,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    const { user } = await this.member(req, id);
    return (await this.storage.list<Message>(`direct-message:${id}`))
      .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))
      .map((item) => ({
        id: item.id,
        text: item.text,
        timestamp: item.timestamp,
        mine: item.sender === user.email,
      }));
  }
  @Post('conversations/:id/messages')
  async send(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { text?: unknown; id?: unknown },
  ) {
    const { user } = await this.member(req, id);
    this.auth.mutation(req, 120, user.email);
    if (
      typeof body.text !== 'string' ||
      !body.text.trim() ||
      body.text.length > 4000
    )
      throw new BadRequestException('Messages must contain 1–4,000 characters');
    if (typeof body.id !== 'string' || !/^[a-f0-9-]{36}$/.test(body.id))
      throw new BadRequestException('Invalid message ID');
    const message: Message = {
      id: body.id,
      conversationId: id,
      sender: user.email,
      text: body.text.trim(),
      timestamp: Date.now(),
    };
    // Sender-scoped keys make retries idempotent without allowing another member to overwrite a message.
    await this.storage.insert(
      `direct-message:${id}`,
      tokenHash(user.email + body.id),
      message,
    );
    return { ok: true };
  }
}
