export declare class MailService {
    private readonly logger;
    link(path: string, token: string): string;
    send(to: string, subject: string, text: string): Promise<void>;
}
