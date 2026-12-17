import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PasswordHasher } from '../auth/password-hasher.service.js';
import { CLOCK, type Clock } from '../common/clock/clock.js';
import type { Env } from '../config/env.schema.js';
import { MAILER } from '../mail/mail.tokens.js';
import { invitationEmail } from '../mail/templates/invitation.email.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AcceptInvitationDto } from './dto/accept-invitation.dto.js';
import type { CreateInvitationDto } from './dto/create-invitation.dto.js';
import type { InvitationDto } from './dto/invitation.dto.js';
import { generateInvitationToken, hashInvitationToken } from './invitation-token.js';
import type { Mailer } from '../mail/mail.interface.js';

export const INVITATION_TTL_MS = 72 * 60 * 60 * 1000;
export const INVALID_INVITATION = 'Invitation is invalid or expired';

@Injectable()
export class InvitationsService {
    private readonly appUrl: string;

    constructor(
        private readonly prisma: PrismaService,
        private readonly hasher: PasswordHasher,
        @Inject(MAILER) private readonly mailer: Mailer,
        @Inject(CLOCK) private readonly now: Clock,
        config: ConfigService<Env, true>
    ) {
        this.appUrl = config.get('APP_URL', { infer: true });
    }

    async create({ email, role }: CreateInvitationDto): Promise<InvitationDto> {
        const now = this.now();
        const token = generateInvitationToken();
        const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

        const invitation = await this.prisma.$transaction(async (tx) => {
            // Upsert the user: if they already exist, update their role. If they don't exist, create them.
            const user = await tx.user.upsert({
                where: { email },
                create: { email, role },
                update: { role },
                select: { id: true, passwordHash: true },
            });
            if (user.passwordHash) {
                // Throwing inside the callback rolls back the upsert too.
                throw new ConflictException('User has already set a password');
            }

            // Only the newest link works: older unused ones are closed.
            await tx.invitation.updateMany({
                where: { userId: user.id, usedAt: null },
                data: { usedAt: now },
            });

            return tx.invitation.create({
                data: { userId: user.id, tokenHash: hashInvitationToken(token), expiresAt },
                select: { id: true, expiresAt: true },
            });
        });

        // Email sent after the transaction has completed.
        await this.mailer.send({
            to: email,
            ...invitationEmail({ link: `${this.appUrl}/invite/${token}`, expiresAt }),
        });

        return { id: invitation.id, email, expiresAt: invitation.expiresAt };
    }

    async accept({ token, password }: AcceptInvitationDto): Promise<void> {
        const now = this.now();
        const invitation = await this.prisma.invitation.findUnique({
            where: { tokenHash: hashInvitationToken(token) },
            select: { id: true, userId: true, expiresAt: true, usedAt: true },
        });
        if (!invitation || invitation.usedAt || invitation.expiresAt <= now) {
            throw new BadRequestException(INVALID_INVITATION);
        }

        // Hash before the transaction: it takes ~0.5 s and must not hold a DB connection.
        const passwordHash = await this.hasher.hash(password);

        await this.prisma.$transaction(async (tx) => {
            // Check and mark in one statement: of two parallel requests, only one gets count 1.
            const { count } = await tx.invitation.updateMany({
                where: { id: invitation.id, usedAt: null, expiresAt: { gt: now } },
                data: { usedAt: now },
            });
            if (count !== 1) {
                throw new BadRequestException(INVALID_INVITATION);
            }

            await tx.user.update({ where: { id: invitation.userId }, data: { passwordHash } });
        });
    }
}
