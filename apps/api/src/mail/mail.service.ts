import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { Env } from '../config/env.schema.js';
import type { Mailer } from './mail.tokens.js';
import type { MailMessage } from './mail.interface.js';

@Injectable()
export class MailService implements Mailer, OnModuleDestroy {
    private readonly transporter: Transporter;
    private readonly from: string;

    constructor(config: ConfigService<Env, true>) {
        this.transporter = createTransport({
            host: config.get('SMTP_HOST', { infer: true }),
            port: config.get('SMTP_PORT', { infer: true }),
            secure: false, // Mailpit: plain SMTP. Production: STARTTLS on 587 or secure: true on 465
        });
        this.from = config.get('MAIL_FROM', { infer: true });
    }

    async send(message: MailMessage): Promise<void> {
        await this.transporter.sendMail({ from: { name: 'Document Portal', address: this.from }, ...message });
    }

    onModuleDestroy(): void {
        this.transporter.close();
    }
}
