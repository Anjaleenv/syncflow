import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { clientOrigin, isDeployedEnvironment } from './public-origin.js';
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  configured() {
    return (
      !!process.env.RESEND_API_KEY?.trim() && !!process.env.EMAIL_FROM?.trim()
    );
  }
  ensureAvailable() {
    if (!this.configured() && isDeployedEnvironment())
      throw new ServiceUnavailableException(
        'Email delivery is not configured yet. Please contact the site owner.',
      );
  }
  link(path: string, token: string) {
    return `${clientOrigin()}${path}#token=${encodeURIComponent(token)}`;
  }
  async send(
    to: string,
    subject: string,
    text: string,
  ): Promise<'email' | 'console'> {
    this.ensureAvailable();
    if (!this.configured()) {
      // Only local development may log test links. Hosted environments fail closed.
      this.logger.log(`[Development email] To: ${to}\n${subject}\n${text}`);
      return 'console';
    }
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM!.trim(),
          to: [to],
          subject,
          text,
        }),
      });
      if (!result.ok) {
        this.logger.error(
          `Email provider rejected a request (HTTP ${result.status}). Check the sending key and verified sender domain.`,
        );
        throw new Error('Delivery failed');
      }
      const accepted = (await result.json()) as { id?: unknown };
      if (typeof accepted.id !== 'string' || !accepted.id)
        throw new Error('Missing delivery receipt');
      return 'email';
    } catch {
      // Provider bodies can include recipient data; do not log them or credentials.
      this.logger.error(
        'Email delivery failed. No delivery confirmation was received.',
      );
      throw new ServiceUnavailableException(
        'Email could not be sent. Please try again later.',
      );
    }
  }
}
