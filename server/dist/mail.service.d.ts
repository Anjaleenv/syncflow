export declare class MailService {
    private readonly logger;
    configured(): boolean;
    ensureAvailable(): void;
    link(path: string, token: string): string;
    send(to: string, subject: string, text: string): Promise<'email' | 'console'>;
}
