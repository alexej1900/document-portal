import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PasswordHasher } from '../auth/password-hasher.service.js';
import { CLOCK } from '../common/clock/clock.js';
import { MAILER } from '../mail/mail.tokens.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashInvitationToken } from './invitation-token.js';
import { INVALID_INVITATION, INVITATION_TTL_MS, InvitationsService } from './invitations.service.js';

const NOW = new Date('2026-12-01T12:00:00Z');
const USER_ID = '00000000-0000-7000-8000-000000000010';
const INVITATION_ID = '00000000-0000-7000-8000-000000000020';
const TOKEN = 'test-token';

/** Takes the token back out of the link in the email that was sent. */
function tokenFromEmail(text: string): string {
    const match = /\/invite\/(\S+)/.exec(text);
    if (!match?.[1]) throw new Error('No invitation link in the email');
    return match[1];
}

describe('InvitationsService', () => {
    let service: InvitationsService;
    let prisma: {
        $transaction: ReturnType<typeof vi.fn>;
        user: { upsert: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
        invitation: {
            findUnique: ReturnType<typeof vi.fn>;
            updateMany: ReturnType<typeof vi.fn>;
            create: ReturnType<typeof vi.fn>;
        };
    };
    let hasher: { hash: ReturnType<typeof vi.fn> };
    let mailer: { send: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        prisma = {
            $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback(prisma)),
            user: { upsert: vi.fn(), update: vi.fn() },
            invitation: { findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
        };
        hasher = { hash: vi.fn().mockResolvedValue('scrypt$hashed') };
        mailer = { send: vi.fn().mockResolvedValue(undefined) };

        const moduleRef = await Test.createTestingModule({
            providers: [
                InvitationsService,
                { provide: PrismaService, useValue: prisma },
                { provide: PasswordHasher, useValue: hasher },
                { provide: MAILER, useValue: mailer },
                { provide: CLOCK, useValue: () => NOW },
                { provide: ConfigService, useValue: { get: () => 'http://app.test' } },
            ],
        }).compile();

        service = moduleRef.get(InvitationsService);
    });

    describe('create', () => {
        beforeEach(() => {
            prisma.user.upsert.mockResolvedValue({ id: USER_ID, passwordHash: null });
            prisma.invitation.updateMany.mockResolvedValue({ count: 0 });
            prisma.invitation.create.mockImplementation(({ data }: { data: { expiresAt: Date } }) =>
                Promise.resolve({ id: INVITATION_ID, expiresAt: data.expiresAt })
            );
        });

        it('stores only the hash of the token that the email carries', async () => {
            await service.create({ email: 'anna@example.ch', role: 'EXTERN' });

            // lastCall: the arguments of the last call, or undefined if there was none.
            const tokenHash = prisma.invitation.create.mock.lastCall?.[0].data.tokenHash;
            const message = mailer.send.mock.lastCall?.[0];
            const token = tokenFromEmail(message?.text ?? '');

            expect(message?.to).toBe('anna@example.ch');
            expect(message?.text).toContain(`http://app.test/invite/${token}`);
            expect(tokenHash).not.toBe(token);
            expect(tokenHash).toBe(hashInvitationToken(token));
        });

        it('returns the invitation without the token, valid for 72 hours', async () => {
            const expiresAt = new Date(NOW.getTime() + INVITATION_TTL_MS);

            await expect(service.create({ email: 'anna@example.ch', role: 'EXTERN' })).resolves.toEqual({
                id: INVITATION_ID,
                email: 'anna@example.ch',
                expiresAt,
            });
            expect(expiresAt.toISOString()).toBe('2026-12-04T12:00:00.000Z');
        });

        it('closes older unused invitations of the user', async () => {
            await service.create({ email: 'anna@example.ch', role: 'EXTERN' });

            expect(prisma.invitation.updateMany).toHaveBeenCalledWith({
                where: { userId: USER_ID, usedAt: null },
                data: { usedAt: NOW },
            });
        });

        it('rejects a user who has already set a password, without creating or sending', async () => {
            prisma.user.upsert.mockResolvedValue({ id: USER_ID, passwordHash: 'scrypt$existing' });

            await expect(service.create({ email: 'anna@example.ch', role: 'EXTERN' })).rejects.toBeInstanceOf(
                ConflictException
            );
            expect(prisma.invitation.create).not.toHaveBeenCalled();
            expect(mailer.send).not.toHaveBeenCalled();
        });

        it('sends no email when the transaction fails', async () => {
            prisma.$transaction.mockRejectedValue(new Error('database is down'));

            await expect(service.create({ email: 'anna@example.ch', role: 'EXTERN' })).rejects.toThrow(
                'database is down'
            );
            expect(mailer.send).not.toHaveBeenCalled();
        });
    });

    describe('accept', () => {
        const openInvitation = {
            id: INVITATION_ID,
            userId: USER_ID,
            expiresAt: new Date('2026-12-02T12:00:00Z'),
            usedAt: null,
        };

        it('sets the hashed password and marks the invitation as used', async () => {
            prisma.invitation.findUnique.mockResolvedValue(openInvitation);
            prisma.invitation.updateMany.mockResolvedValue({ count: 1 });

            await service.accept({ token: TOKEN, password: 'correct horse battery' });

            expect(prisma.invitation.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({ where: { tokenHash: hashInvitationToken(TOKEN) } })
            );
            expect(hasher.hash).toHaveBeenCalledWith('correct horse battery');
            expect(prisma.invitation.updateMany).toHaveBeenCalledWith({
                where: { id: INVITATION_ID, usedAt: null, expiresAt: { gt: NOW } },
                data: { usedAt: NOW },
            });
            expect(prisma.user.update).toHaveBeenCalledWith({
                where: { id: USER_ID },
                data: { passwordHash: 'scrypt$hashed' },
            });
        });

        it.each([
            ['unknown', null],
            ['already used', { ...openInvitation, usedAt: new Date('2026-12-01T10:00:00Z') }],
            ['expired', { ...openInvitation, expiresAt: new Date('2026-12-01T11:59:59Z') }],
            ['expiring right now', { ...openInvitation, expiresAt: NOW }],
        ])('rejects an %s invitation with the same message, before hashing', async (_case, invitation) => {
            prisma.invitation.findUnique.mockResolvedValue(invitation);

            const result = service.accept({ token: TOKEN, password: 'correct horse battery' });

            await expect(result).rejects.toBeInstanceOf(BadRequestException);
            await expect(result).rejects.toThrow(INVALID_INVITATION);
            expect(hasher.hash).not.toHaveBeenCalled();
            expect(prisma.$transaction).not.toHaveBeenCalled();
        });

        it('rejects when a parallel request used the invitation first', async () => {
            prisma.invitation.findUnique.mockResolvedValue(openInvitation);
            prisma.invitation.updateMany.mockResolvedValue({ count: 0 });

            await expect(service.accept({ token: TOKEN, password: 'correct horse battery' })).rejects.toThrow(
                INVALID_INVITATION
            );
            expect(prisma.user.update).not.toHaveBeenCalled();
        });
    });
});
