import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { StorageService } from './storage.service.js';
import type { User } from './auth.service.js';
export type Role = 'owner' | 'editor' | 'viewer';
export interface Workspace {
  id: string;
  kind: 'board' | 'meeting';
  title: string;
  owner: string;
  members: { email: string; role: 'editor' | 'viewer' }[];
  guestRole: 'none' | 'editor' | 'viewer';
  createdAt: number;
  deleted?: boolean;
}
@Injectable()
export class WorkspacesService {
  constructor(private readonly storage: StorageService) {}
  role(workspace: Workspace, user: User | null): Role | null {
    if (workspace.deleted) return null;
    if (user?.email === workspace.owner) return 'owner';
    return (
      workspace.members.find(
        (member) => user?.verified && member.email === user.email,
      )?.role || (workspace.guestRole === 'none' ? null : workspace.guestRole)
    );
  }
  async access(id: string, user: User | null, edit = false) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id))
      throw new BadRequestException('Invalid workspace');
    const workspace = await this.storage.read<Workspace>('workspace', id);
    // Unowned rooms from before accounts remain shared; they cannot be claimed by a visitor.
    const role = workspace ? this.role(workspace, user) : 'editor';
    if (!role || (edit && role === 'viewer'))
      throw new ForbiddenException(
        'You do not have permission to access or edit this workspace',
      );
    return { workspace, role };
  }
  async owner(id: string, user: User) {
    const workspace = await this.storage.read<Workspace>('workspace', id);
    if (!workspace || workspace.deleted)
      throw new NotFoundException('Workspace not found');
    if (workspace.owner !== user.email)
      throw new ForbiddenException('Only the owner can manage this workspace');
    return workspace;
  }
  async create(user: User, kind: unknown, title: unknown) {
    if (
      !['board', 'meeting'].includes(kind as string) ||
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 200
    )
      throw new BadRequestException(
        'Choose a workspace type and title (1–200 characters)',
      );
    const workspace: Workspace = {
      id: randomUUID(),
      kind: kind as Workspace['kind'],
      title: title.trim(),
      owner: user.email,
      members: [],
      guestRole: 'none',
      createdAt: Date.now(),
    };
    await this.storage.insert('workspace', workspace.id, workspace);
    return workspace;
  }
  async list(user: User) {
    const all = await this.storage.list<Workspace>('workspace');
    const recent = await this.storage.list<{
      email: string;
      id: string;
      lastOpened: number;
      kind?: 'board' | 'meeting';
    }>('recent');
    const visits = new Map(
      recent
        .filter((v) => v.email === user.email)
        .map((v) => [v.id, v.lastOpened]),
    );
    const ownedAndShared = all
      .filter(
        (w) =>
          !w.deleted &&
          (w.owner === user.email ||
            w.members.some((m) => m.email === user.email && user.verified) ||
            (visits.has(w.id) && this.role(w, user))),
      )
      .map((w) => ({
        ...this.summary(w, user),
        lastOpened: visits.get(w.id) || null,
      }));
    const legacy = recent
      .filter((r) => r.email === user.email && !all.some((w) => w.id === r.id))
      .map((r) => ({
        id: r.id,
        kind: r.kind || ('board' as const),
        title: r.kind === 'meeting' ? 'Shared meeting' : 'Shared board',
        role: 'editor' as const,
        guestRole: 'editor' as const,
        createdAt: r.lastOpened,
        lastOpened: r.lastOpened,
        legacy: true,
      }));
    return [...ownedAndShared, ...legacy].sort(
      (a, b) => (b.lastOpened || b.createdAt) - (a.lastOpened || a.createdAt),
    );
  }
  summary(workspace: Workspace, user: User | null) {
    const owner = user?.email === workspace.owner;
    return {
      id: workspace.id,
      kind: workspace.kind,
      title: workspace.title,
      createdAt: workspace.createdAt,
      guestRole: workspace.guestRole,
      role: this.role(workspace, user),
      ...(owner ? { members: workspace.members } : {}),
    };
  }
}
