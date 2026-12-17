import { Module } from '@nestjs/common';
import { MailService } from './mail.service.js';
import { MAILER } from './mail.tokens.js';

@Module({
    providers: [{ provide: MAILER, useClass: MailService }],
    exports: [MAILER],
})
export class MailModule {}
