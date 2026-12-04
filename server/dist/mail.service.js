var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var MailService_1;
import { Injectable, Logger, ServiceUnavailableException, } from '@nestjs/common';
import { clientOrigin, isDeployedEnvironment } from './public-origin.js';
let MailService = MailService_1 = class MailService {
    logger = new Logger(MailService_1.name);
    configured() {
        return process.env.BREVO_API_KEY?.trim()
            ? !!process.env.BREVO_FROM_EMAIL?.trim()
            : !!process.env.RESEND_API_KEY?.trim() &&
                !!process.env.EMAIL_FROM?.trim();
    }
    ensureAvailable() {
        if (!this.configured() && isDeployedEnvironment())
            throw new ServiceUnavailableException('Email delivery is not configured yet. Please contact the site owner.');
    }
    link(path, token) {
        return `${clientOrigin()}${path}#token=${encodeURIComponent(token)}`;
    }
    async send(to, subject, text) {
        this.ensureAvailable();
        if (!this.configured()) {
            this.logger.log(`[Development email] To: ${to}\n${subject}\n${text}`);
            return 'console';
        }
        try {
            const brevo = !!process.env.BREVO_API_KEY?.trim();
            const result = await fetch(brevo
                ? 'https://api.brevo.com/v3/smtp/email'
                : 'https://api.resend.com/emails', {
                method: 'POST',
                signal: AbortSignal.timeout(10000),
                headers: {
                    ...(brevo
                        ? { 'api-key': process.env.BREVO_API_KEY.trim() }
                        : {
                            Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
                        }),
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(brevo
                    ? {
                        sender: {
                            name: 'SyncFlow',
                            email: process.env.BREVO_FROM_EMAIL.trim(),
                        },
                        to: [{ email: to }],
                        subject,
                        textContent: text,
                    }
                    : {
                        from: process.env.EMAIL_FROM.trim(),
                        to: [to],
                        subject,
                        text,
                    }),
            });
            if (!result.ok) {
                this.logger.error(`Email provider rejected a request (HTTP ${result.status}). Check the sending key and verified sender domain.`);
                throw new Error('Delivery failed');
            }
            const accepted = (await result.json());
            const receipt = brevo ? accepted.messageId : accepted.id;
            if (typeof receipt !== 'string' || !receipt)
                throw new Error('Missing delivery receipt');
            return 'email';
        }
        catch {
            this.logger.error('Email delivery failed. No delivery confirmation was received.');
            throw new ServiceUnavailableException('Email could not be sent. Please try again later.');
        }
    }
};
MailService = MailService_1 = __decorate([
    Injectable()
], MailService);
export { MailService };
//# sourceMappingURL=mail.service.js.map