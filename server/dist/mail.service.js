var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var MailService_1;
import { Injectable, Logger, ServiceUnavailableException, } from '@nestjs/common';
let MailService = MailService_1 = class MailService {
    logger = new Logger(MailService_1.name);
    link(path, token) {
        const base = process.env.CLIENT_URL || 'http://localhost:3001';
        if (process.env.NODE_ENV === 'production' &&
            (!process.env.CLIENT_URL || !base.startsWith('https://')))
            throw new ServiceUnavailableException('Configure an HTTPS CLIENT_URL for email links');
        return `${new URL(base).origin}${path}#token=${encodeURIComponent(token)}`;
    }
    async send(to, subject, text) {
        if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
            if (process.env.NODE_ENV === 'production')
                throw new ServiceUnavailableException('Email delivery is not configured');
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
            if (!result.ok)
                throw new Error('Delivery failed');
        }
        catch {
            this.logger.error('Email delivery failed; check provider configuration.');
            throw new ServiceUnavailableException('Email could not be sent. Please try again later.');
        }
    }
};
MailService = MailService_1 = __decorate([
    Injectable()
], MailService);
export { MailService };
//# sourceMappingURL=mail.service.js.map