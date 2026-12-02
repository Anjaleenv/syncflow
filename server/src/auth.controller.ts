import { isDeployedEnvironment } from './public-origin.js';
import { avatarValue } from './avatar.js';
import { AccessEvents } from './access-events.service.js';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Req,
  Res,
  UnauthorizedException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { StorageService } from './storage.service.js';
import {
  AuthService,
  emailAddress,
  passwordValue,
  passwordHash,
  matchesPassword,
  newToken,
  tokenHash,
} from './auth.service.js';
import type { User } from './auth.service.js';
import { MailService } from './mail.service.js';
interface EmailToken {
  email: string;
  expires: number;
  authVersion: number;
}
const lifetime = 7 * 24 * 60 * 60 * 1000;
@Controller('auth')
export class AuthController {
  constructor(
    private readonly storage: StorageService,
    private readonly auth: AuthService,
    private readonly mail: MailService,
    private readonly accessEvents: AccessEvents,
  ) {}
  private async session(user: User, res: Response) {
    const token = newToken();
    await this.storage.write('session', tokenHash(token), {
      email: user.email,
      expires: Date.now() + lifetime,
      authVersion: user.authVersion || 0,
    });
    res.clearCookie('syncflow_session', { path: '/api/auth' });
    res.cookie('syncflow_session', token, {
      httpOnly: true,
      secure: isDeployedEnvironment(),
      sameSite: 'lax',
      path: '/api',
      maxAge: lifetime,
    });
    res.setHeader('Cache-Control', 'no-store');
    return this.auth.publicUser(user);
  }
  private async emailToken(user: User, kind: 'verify' | 'reset') {
    this.mail.ensureAvailable();
    const token = newToken();
    const key = tokenHash(token);
    await this.storage.write(kind, key, {
      email: user.email,
      expires: Date.now() + (kind === 'verify' ? 24 * 60 : 30) * 60_000,
      authVersion: user.authVersion || 0,
    });
    try {
      return await this.mail.send(
        user.email,
        kind === 'verify'
          ? 'Verify your SyncFlow email'
          : 'Reset your SyncFlow password',
        `${kind === 'verify' ? 'Confirm your email address' : 'Choose a new password'}: ${this.mail.link(kind === 'verify' ? '/verify-email' : '/reset-password', token)}\nThis link expires ${kind === 'verify' ? 'in 24 hours' : 'in 30 minutes'}. If you did not request this, ignore this message.`,
      );
    } catch (error) {
      await this.storage.remove(kind, key);
      throw error;
    }
  }
  @Post('signup')
  async signup(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.auth.mutation(req, 20);
    const email = emailAddress(body?.email),
      password = passwordValue(body?.password);
    if (
      typeof body?.name !== 'string' ||
      !body.name.trim() ||
      body.name.trim().length > 100
    )
      throw new BadRequestException('Name must contain 1–100 characters');
    const user: User = {
      name: body.name.trim(),
      email,
      ...(await passwordHash(password)),
      verified: false,
      authVersion: 0,
    };
    if (!(await this.storage.insert('user', email, user)))
      throw new ConflictException('An account with this email already exists');
    let verificationSent = true;
    try {
      verificationSent = (await this.emailToken(user, 'verify')) === 'email';
    } catch {
      verificationSent = false;
      Logger.warn(
        'Account created; verification delivery failed. The user can resend from settings.',
        'AuthController',
      );
    }
    return { ...(await this.session(user, res)), verificationSent };
  }
  @Post('login')
  async login(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.auth.mutation(req, 20);
    const email = emailAddress(body?.email),
      password = passwordValue(body?.password);
    const user = await this.storage.read<User>('user', email);
    if (!(await matchesPassword(user, password)))
      throw new UnauthorizedException('Invalid email or password');
    return this.session(user!, res);
  }
  @Get('me')
  async me(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    return this.auth.publicUser(await this.auth.require(req));
  }
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.auth.mutation(req);
    await this.storage.remove('session', this.auth.sessionKey(req));
    this.accessEvents.session(this.auth.sessionKey(req));
    for (const path of ['/api', '/api/auth'])
      res.clearCookie('syncflow_session', {
        path,
        httpOnly: true,
        sameSite: 'lax',
        secure: isDeployedEnvironment(),
      });
    res.setHeader('Cache-Control', 'no-store');
    return { ok: true };
  }
  @Patch('profile')
  async profile(@Body() body: Record<string, unknown>, @Req() req: Request) {
    this.auth.mutation(req);
    const user = await this.auth.require(req);
    if (
      typeof body?.name !== 'string' ||
      !body.name.trim() ||
      body.name.trim().length > 100
    )
      throw new BadRequestException('Name must contain 1–100 characters');
    const avatar = avatarValue(body.avatar);
    const updated = await this.storage.update<User>(
      'user',
      user.email,
      (current) => ({ ...current, name: (body.name as string).trim(), avatar }),
    );
    return this.auth.publicUser(updated);
  }
  @Post('password')
  async password(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.auth.mutation(req, 20);
    const user = await this.auth.require(req);
    const password = passwordValue(body?.password);
    if (
      typeof body?.currentPassword !== 'string' ||
      !(await matchesPassword(user, body.currentPassword))
    )
      throw new UnauthorizedException('Current password is incorrect');
    if (password === body.currentPassword)
      throw new BadRequestException(
        'Choose a password different from your current password',
      );
    const hashed = await passwordHash(password);
    await this.storage.update<User>('user', user.email, (current) => {
      if (current.hash !== user.hash)
        throw new UnauthorizedException(
          'Account changed. Please log in again.',
        );
      return {
        ...current,
        ...hashed,
        authVersion: (current.authVersion || 0) + 1,
      };
    });
    this.accessEvents.account(user.email);
    for (const path of ['/api', '/api/auth'])
      res.clearCookie('syncflow_session', {
        path,
        httpOnly: true,
        sameSite: 'lax',
        secure: isDeployedEnvironment(),
      });
    res.setHeader('Cache-Control', 'no-store');
    return { ok: true };
  }
  @Post('verification')
  async verification(@Req() req: Request) {
    const user = await this.auth.require(req);
    this.auth.mutation(req, 3, user.email);
    if (user.verified)
      return { message: 'Your email is already verified.', emailSent: false };
    const delivery = await this.emailToken(user, 'verify');
    return {
      message:
        delivery === 'email'
          ? 'Verification email sent. Check your inbox and spam folder.'
          : 'A test verification link was written to the local server console. No email was sent.',
      emailSent: delivery === 'email',
    };
  }
  @Get('email-status')
  async emailStatus(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.require(req);
    res.setHeader('Cache-Control', 'no-store');
    return { configured: this.mail.configured() };
  }
  @Post('verify')
  async verify(@Body() body: Record<string, unknown>, @Req() req: Request) {
    this.auth.mutation(req, 20);
    const token = await this.consume('verify', body?.token);
    await this.storage.update<User>('user', token.email, (user) => {
      if ((user.authVersion || 0) !== token.authVersion)
        throw new BadRequestException(
          'Link is no longer valid. Request a new one.',
        );
      return { ...user, verified: true };
    });
    return { ok: true };
  }
  @Post('forgot-password')
  async forgot(@Body() body: Record<string, unknown>, @Req() req: Request) {
    this.auth.mutation(req, 3);
    const email = emailAddress(body?.email);
    // An unavailable service is disclosed equally for every address, without revealing accounts.
    this.mail.ensureAvailable();
    const user = await this.storage.read<User>('user', email);
    if (user) {
      // Always return the same response, including delivery failures, to avoid account enumeration.
      try {
        await this.emailToken(user, 'reset');
      } catch {
        Logger.warn('Password reset delivery failed', 'AuthController');
      }
    }
    return {
      message: 'If an account exists, a password reset link will be sent.',
    };
  }
  private async consume(kind: string, raw: unknown) {
    if (typeof raw !== 'string' || !/^[a-f0-9]{64}$/.test(raw))
      throw new BadRequestException('Invalid link');
    const token = await this.storage.take<EmailToken>(kind, tokenHash(raw));
    if (!token || token.expires < Date.now())
      throw new BadRequestException(
        'This link has expired or was already used. Request a new one.',
      );
    return token;
  }
  @Post('reset-password')
  async reset(@Body() body: Record<string, unknown>, @Req() req: Request) {
    this.auth.mutation(req, 20);
    const password = passwordValue(body?.password);
    const token = await this.consume('reset', body?.token);
    const hashed = await passwordHash(password);
    await this.storage.update<User>('user', token.email, (user) => {
      if ((user.authVersion || 0) !== token.authVersion)
        throw new BadRequestException(
          'Link is no longer valid. Request a new one.',
        );
      return { ...user, ...hashed, authVersion: (user.authVersion || 0) + 1 };
    });
    this.accessEvents.account(token.email);
    return { ok: true };
  }
  @Post('socket-ticket')
  async ticket(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.auth.mutation(req, 120);
    await this.auth.require(req);
    const ticket = newToken();
    await this.storage.write('socket-ticket', tokenHash(ticket), {
      sessionKey: this.auth.sessionKey(req),
      expires: Date.now() + 30_000,
    });
    res.setHeader('Cache-Control', 'no-store');
    return { ticket };
  }
}
