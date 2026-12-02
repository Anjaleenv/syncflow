import { AccessEvents } from './access-events.service.js';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  ForbiddenException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { StorageService } from './storage.service.js';
import type { ScheduledMeeting } from './storage.service.js';
import { AuthService } from './auth.service.js';
import { WorkspacesService } from './workspaces.service.js';
import type { Workspace } from './workspaces.service.js';
@Controller('meetings')
export class MeetingsController {
  constructor(
    private readonly storage: StorageService,
    private readonly auth: AuthService,
    private readonly spaces: WorkspacesService,
    private readonly accessEvents: AccessEvents,
  ) {}
  @Get()
  async list(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    const user = await this.auth.require(req);
    const workspaces = await this.spaces.list(user);
    const accessible = new Map(workspaces.map((w) => [w.id, w]));
    return (await this.storage.listMeetings())
      .filter((m) => accessible.has(m.id))
      .map((m) => ({
        ...m,
        title: accessible.get(m.id)!.title,
        role: accessible.get(m.id)!.role,
      }));
  }
  @Post()
  async create(@Body() value: ScheduledMeeting, @Req() req: Request) {
    this.auth.mutation(req);
    const user = await this.auth.require(req);
    const meeting = this.storage.normalizeMeeting(value);
    let workspace = await this.storage.read<Workspace>('workspace', meeting.id);
    if (!workspace) {
      if (
        (await this.storage.read('meeting', meeting.id)) ||
        (await this.storage.read('board', meeting.id))
      )
        throw new ForbiddenException(
          'An existing shared room cannot be claimed',
        );
      await this.storage.insert('workspace', meeting.id, {
        id: meeting.id,
        kind: 'meeting',
        title: meeting.title,
        owner: user.email,
        members: [],
        guestRole: 'none',
        createdAt: Date.now(),
      } satisfies Workspace);
      workspace = await this.storage.read<Workspace>('workspace', meeting.id);
    }
    if (
      workspace?.owner !== user.email ||
      workspace.deleted ||
      workspace.kind !== 'meeting'
    )
      throw new ForbiddenException('Only the meeting owner can schedule it');
    return this.storage.saveMeeting(meeting);
  }
  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: Request) {
    this.auth.mutation(req);
    await this.spaces.owner(id, await this.auth.require(req));
    await this.storage.update<Workspace>('workspace', id, (w) => ({
      ...w,
      deleted: true,
      guestRole: 'none',
      members: [],
    }));
    this.accessEvents.workspace(id);
    return this.storage.deleteMeeting(id);
  }
}
