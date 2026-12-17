import { Module } from '@nestjs/common';
import { PasswordHasher } from '../auth/password-hasher.service.js';
import { CLOCK, systemClock } from '../common/clock/clock.js';
import { MailModule } from '../mail/mail.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { InvitationsController } from './invitations.controller.js';
import { InvitationsService } from './invitations.service.js';

@Module({
    imports: [PrismaModule, MailModule],
    controllers: [InvitationsController],
    providers: [InvitationsService, PasswordHasher, { provide: CLOCK, useValue: systemClock }],
})
export class InvitationsModule {}
