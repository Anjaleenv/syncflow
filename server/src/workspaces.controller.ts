import { AccessEvents } from './access-events.service.js';
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  Res,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  AuthService,
  emailAddress,
  newToken,
  tokenHash,
} from './auth.service.js';
import { StorageService } from './storage.service.js';
import { WorkspacesService } from './workspaces.service.js';
import type { Workspace } from './workspaces.service.js';
import { MailService } from './mail.service.js';
interface Invitation {
  id: string;
  workspaceId: string;
  email: string;
  role: 'editor' | 'viewer';
  expires: number;
}
@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly storage: StorageService,
    private readonly auth: AuthService,
    private readonly spaces: WorkspacesService,
    private readonly mail: MailService,
    private readonly accessEvents: AccessEvents,
  ) {}
  @Get()
  async list(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    return this.spaces.list(await this.auth.require(req));
  }
  @Post()
  async create(@Body() body: Record<string, unknown>, @Req() req: Request) {
    this.auth.mutation(req);
    const user = await this.auth.require(req);
    return this.spaces.summary(
      await this.spaces.create(user, body?.kind, body?.title),
      user,
    );
  }
  @Post('accept-invitation')
  async accept(@Body() body: Record<string, unknown>, @Req() req: Request) {
    this.auth.mutation(req, 20);
    const user = await this.auth.require(req);
    this.auth.verified(user);
    if (typeof body?.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token))
      throw new BadRequestException('Invalid invitation');
    const key = tokenHash(body.token);
    const invitation = await this.storage.read<Invitation>('invitation', key);
    if (!invitation || invitation.expires < Date.now())
      throw new BadRequestException('Invitation expired or revoked');
    if (invitation.email !== user.email)
      throw new ForbiddenException(
        'Log in with the email address this invitation was sent to',
      );
    const workspace = await this.storage.read<Workspace>(
      'workspace',
      invitation.workspaceId,
    );
    if (!workspace || workspace.deleted)
      throw new BadRequestException('Workspace no longer exists');
    if (!(await this.storage.take('invitation', key)))
      throw new BadRequestException('Invitation already used or revoked');
    const updated = await this.storage.update<Workspace>(
      'workspace',
      workspace.id,
      (current) => {
        if (current.deleted)
          throw new BadRequestException('Workspace no longer exists');
        if (current.owner === user.email) return current;
        return {
          ...current,
          members: [
            ...current.members.filter((m) => m.email !== user.email),
            { email: user.email, role: invitation.role },
          ],
        };
      },
    );
    return this.spaces.summary(updated, user);
  }
  @Get(':id')
  async get(
    @Param('id') id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    const user = await this.auth.optional(req);
    const { workspace, role } = await this.spaces.access(id, user);
    return workspace
      ? this.spaces.summary(workspace, user)
      : {
          id,
          kind: 'board',
          title: 'Shared workspace',
          role,
          guestRole: 'editor',
          legacy: true,
        };
  }
  @Post(':id/visit')
  async visit(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: Record<string, unknown>,
  ) {
    this.auth.mutation(req, 120);
    const user = await this.auth.require(req);
    const { workspace } = await this.spaces.access(id, user);
    await this.storage.write('recent', tokenHash(`${user.email}:${id}`), {
      email: user.email,
      id,
      lastOpened: Date.now(),
      kind: workspace?.kind || (body?.kind === 'meeting' ? 'meeting' : 'board'),
    });
    return { ok: true };
  }
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
  ) {
    this.auth.mutation(req);
    const user = await this.auth.require(req);
    await this.spaces.owner(id, user);
    if (
      body?.title !== undefined &&
      (typeof body.title !== 'string' ||
        !body.title.trim() ||
        body.title.trim().length > 200)
    )
      throw new BadRequestException('Title must contain 1–200 characters');
    if (
      body?.guestRole !== undefined &&
      !['none', 'editor', 'viewer'].includes(body.guestRole as string)
    )
      throw new BadRequestException('Invalid guest role');
    const updated = await this.storage.update<Workspace>(
      'workspace',
      id,
      (current) => ({
        ...current,
        title:
          typeof body.title === 'string' ? body.title.trim() : current.title,
        guestRole:
          (body.guestRole as Workspace['guestRole']) || current.guestRole,
      }),
    );
    this.accessEvents.workspace(id);
    return this.spaces.summary(updated, user);
  }
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: Request) {
    this.auth.mutation(req);
    const user = await this.auth.require(req);
    await this.spaces.owner(id, user);
    // Keep a tombstone so a deleted private ID never becomes a guest room.
    await this.storage.update<Workspace>('workspace', id, (w) => ({
      ...w,
      deleted: true,
      guestRole: 'none',
      members: [],
    }));
    this.accessEvents.workspace(id);
    return { ok: true };
  }
  @Patch(':id/members')
  async member(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
  ) {
    this.auth.mutation(req);
    const user = await this.auth.require(req);
    await this.spaces.owner(id, user);
    const email = emailAddress(body?.email);
    if (
      email === user.email ||
      !['editor', 'viewer', 'remove'].includes(body?.role as string)
    )
      throw new BadRequestException(
        'Choose an editor/viewer role or remove a member',
      );
    const workspace = await this.storage.update<Workspace>(
      'workspace',
      id,
      (current) => ({
        ...current,
        members: [
          ...current.members.filter((m) => m.email !== email),
          ...(body.role === 'remove'
            ? []
            : [{ email, role: body.role as 'editor' | 'viewer' }]),
        ],
      }),
    );
    // Old pending invitations must not restore permissions after a removal/downgrade.
    const pending = await this.storage.list<Invitation>('invitation');
    await Promise.all(
      pending
        .filter((i) => i.workspaceId === id && i.email === email)
        .map((i) => this.storage.remove('invitation', i.id)),
    );
    this.accessEvents.workspace(id);
    return this.spaces.summary(workspace, user);
  }
  @Get(':id/invitations')
  async invitations(
    @Param('id') id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    await this.spaces.owner(id, await this.auth.require(req));
    return (await this.storage.list<Invitation>('invitation')).filter(
      (i) => i.workspaceId === id && i.expires > Date.now(),
    );
  }
  @Post(':id/invitations')
  async invite(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
  ) {
    this.auth.mutation(req, 10);
    const user = await this.auth.require(req);
    this.auth.verified(user);
    const workspace = await this.spaces.owner(id, user);
    const email = emailAddress(body?.email);
    if (
      email === user.email ||
      !['editor', 'viewer'].includes(body?.role as string)
    )
      throw new BadRequestException('Choose a teammate and editor/viewer role');
    const token = newToken(),
      key = tokenHash(token);
    const invitation: Invitation = {
      id: key,
      workspaceId: id,
      email,
      role: body.role as Invitation['role'],
      expires: Date.now() + 7 * 24 * 60 * 60_000,
    };
    const url = this.mail.link('/invite', token);
    await this.storage.write('invitation', key, invitation);
    let emailSent = false;
    if (body.sendEmail === true) {
      try {
        const delivery = await this.mail.send(
          email,
          'You are invited to a SyncFlow workspace',
          `${user.name} invited you to ${workspace.title} as ${invitation.role}.\nAccept within seven days: ${url}\nLog in or sign up with ${email} and verify your email to accept.`,
        );
        emailSent = delivery === 'email';
      } catch {
        /* The owner can still copy the invitation link. */
      }
    }
    return { ...invitation, url, emailSent };
  }
  @Delete(':id/invitations/:invitationId')
  async revoke(
    @Param('id') id: string,
    @Param('invitationId') invitationId: string,
    @Req() req: Request,
  ) {
    this.auth.mutation(req);
    await this.spaces.owner(id, await this.auth.require(req));
    const invitation = await this.storage.read<Invitation>(
      'invitation',
      invitationId,
    );
    if (invitation?.workspaceId === id)
      await this.storage.remove('invitation', invitationId);
    return { ok: true };
  }
}
