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
    return process.env.BREVO_API_KEY?.trim()
      ? !!process.env.BREVO_FROM_EMAIL?.trim()
      : !!process.env.RESEND_API_KEY?.trim() &&
          !!process.env.EMAIL_FROM?.trim();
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
      const brevo = !!process.env.BREVO_API_KEY?.trim();
      const result = await fetch(
        brevo
          ? 'https://api.brevo.com/v3/smtp/email'
          : 'https://api.resend.com/emails',
        {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: {
            ...(brevo
              ? { 'api-key': process.env.BREVO_API_KEY!.trim() }
              : {
                  Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
                }),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            brevo
              ? {
                  sender: {
                    name: 'SyncFlow',
                    email: process.env.BREVO_FROM_EMAIL!.trim(),
                  },
                  to: [{ email: to }],
                  subject,
                  textContent: text,
                }
              : {
                  from: process.env.EMAIL_FROM!.trim(),
                  to: [to],
                  subject,
                  text,
                },
          ),
        },
      );
      if (!result.ok) {
        this.logger.error(
          `Email provider rejected a request (HTTP ${result.status}). Check the sending key and verified sender domain.`,
        );
        throw new Error('Delivery failed');
      }
      const accepted = (await result.json()) as {
        id?: unknown;
        messageId?: unknown;
      };
      const receipt = brevo ? accepted.messageId : accepted.id;
      if (typeof receipt !== 'string' || !receipt)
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
