import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { CLOCK } from '../src/common/clock/clock.js';
import { hashInvitationToken } from '../src/invitations/invitation-token.js';
import { MAILER } from '../src/mail/mail.tokens.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const NOW = new Date('2026-12-01T12:00:00Z');
const USER_ID = '00000000-0000-7000-8000-000000000010';
const INVITATION_ID = '00000000-0000-7000-8000-000000000020';

describe('Invitations (e2e)', () => {
    let app: INestApplication<App>;
    let prisma: {
        $transaction: ReturnType<typeof vi.fn>;
        user: { upsert: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
        invitation: {
            findUnique: ReturnType<typeof vi.fn>;
            updateMany: ReturnType<typeof vi.fn>;
            create: ReturnType<typeof vi.fn>;
        };
    };
    let mailer: { send: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        prisma = {
            $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback(prisma)),
            user: { upsert: vi.fn(), update: vi.fn() },
            invitation: { findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
        };
        mailer = { send: vi.fn().mockResolvedValue(undefined) };

        const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
            .overrideProvider(PrismaService)
            .useValue(prisma)
            .overrideProvider(MAILER)
            .useValue(mailer)
            .overrideProvider(CLOCK)
            .useValue(() => NOW)
            .compile();

        app = moduleRef.createNestApplication({ logger: false });
        configureApp(app);
        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    describe('POST /api/invitations', () => {
        beforeEach(() => {
            prisma.user.upsert.mockResolvedValue({ id: USER_ID, passwordHash: null });
            prisma.invitation.updateMany.mockResolvedValue({ count: 0 });
            prisma.invitation.create.mockImplementation(({ data }: { data: { expiresAt: Date } }) =>
                Promise.resolve({ id: INVITATION_ID, expiresAt: data.expiresAt })
            );
        });

        it('normalizes the email, sends the link and returns no token', async () => {
            const response = await request(app.getHttpServer())
                .post('/api/invitations')
                .send({ email: '  Anna@Example.CH ', role: 'EXTERN' })
                .expect(201);

            expect(response.body).toEqual({
                id: INVITATION_ID,
                email: 'anna@example.ch',
                expiresAt: '2026-12-04T12:00:00.000Z',
            });
            expect(prisma.user.upsert).toHaveBeenCalledWith(
                expect.objectContaining({ where: { email: 'anna@example.ch' } })
            );
            expect(mailer.send).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'anna@example.ch',
                    text: expect.stringMatching(/http:\/\/localhost:5173\/invite\/[\w-]{43}/),
                })
            );
        });

        it.each([
            ['an invalid email', { email: 'not-an-email', role: 'EXTERN' }, 'email'],
            ['an unknown role', { email: 'anna@example.ch', role: 'OWNER' }, 'role'],
        ])('returns 400 for %s', async (_case, body, field) => {
            const response = await request(app.getHttpServer()).post('/api/invitations').send(body).expect(400);

            expect(response.body.message).toEqual(expect.arrayContaining([expect.stringContaining(field)]));
            expect(prisma.$transaction).not.toHaveBeenCalled();
        });

        it('returns 409 for a user who has already set a password', async () => {
            prisma.user.upsert.mockResolvedValue({ id: USER_ID, passwordHash: 'scrypt$existing' });

            const response = await request(app.getHttpServer())
                .post('/api/invitations')
                .send({ email: 'anna@example.ch', role: 'EXTERN' })
                .expect(409);

            expect(response.body).toMatchObject({ statusCode: 409, error: 'Conflict' });
            expect(mailer.send).not.toHaveBeenCalled();
        });
    });

    describe('POST /api/invitations/accept', () => {
        const TOKEN = 'a'.repeat(43);

        it('sets the password with a real scrypt hash and returns 204', async () => {
            prisma.invitation.findUnique.mockResolvedValue({
                id: INVITATION_ID,
                userId: USER_ID,
                expiresAt: new Date('2026-12-02T12:00:00Z'),
                usedAt: null,
            });
            prisma.invitation.updateMany.mockResolvedValue({ count: 1 });

            await request(app.getHttpServer())
                .post('/api/invitations/accept')
                .send({ token: TOKEN, password: 'correct horse battery' })
                .expect(204);

            expect(prisma.invitation.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({ where: { tokenHash: hashInvitationToken(TOKEN) } })
            );
            expect(prisma.user.update).toHaveBeenCalledWith({
                where: { id: USER_ID },
                data: { passwordHash: expect.stringMatching(/^scrypt\$17\$8\$1\$/) },
            });
        });

        it('returns 400 with one message for an unknown token', async () => {
            prisma.invitation.findUnique.mockResolvedValue(null);

            const response = await request(app.getHttpServer())
                .post('/api/invitations/accept')
                .send({ token: TOKEN, password: 'correct horse battery' })
                .expect(400);

            expect(response.body.message).toBe('Invitation is invalid or expired');
        });

        it('returns 400 for a short password without looking up the token', async () => {
            await request(app.getHttpServer())
                .post('/api/invitations/accept')
                .send({ token: TOKEN, password: 'short' })
                .expect(400);

            expect(prisma.invitation.findUnique).not.toHaveBeenCalled();
        });
    });
});
