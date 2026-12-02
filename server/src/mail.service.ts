import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  link(path: string, token: string) {
    const base = process.env.CLIENT_URL || 'http://localhost:3001';
    if (
      process.env.NODE_ENV === 'production' &&
      (!process.env.CLIENT_URL || !base.startsWith('https://'))
    )
      throw new ServiceUnavailableException(
        'Configure an HTTPS CLIENT_URL for email links',
      );
    return `${new URL(base).origin}${path}#token=${encodeURIComponent(token)}`;
  }
  async send(to: string, subject: string, text: string) {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      if (process.env.NODE_ENV === 'production')
        throw new ServiceUnavailableException(
          'Email delivery is not configured',
        );
      // Development only. Never expose reset/verification links in API responses.
      this.logger.log(`[Development email] To: ${to}\n${subject}\n${text}`);
      return;
    }
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [to],
          subject,
          text,
        }),
      });
      if (!result.ok) throw new Error('Delivery failed');
    } catch {
      this.logger.error('Email delivery failed; check provider configuration.');
      throw new ServiceUnavailableException(
        'Email could not be sent. Please try again later.',
      );
    }
  }
}
