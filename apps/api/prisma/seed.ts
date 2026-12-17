import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PasswordHasher } from '../src/auth/password-hasher.service.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { Role } from '../src/generated/prisma/enums.js';

const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Development only: every seed user gets this password, so you can log in as each role.
const DEFAULT_SEED_PASSWORD = 'dev-password-change-me';
const MIN_PASSWORD_LENGTH = 12; // the same rule as AcceptInvitationDto

const INTERN_FOLDER_ID = '00000000-0000-7000-8000-000000000000';
const EXTERN_FOLDER_ID = '00000000-0000-7000-8000-000000000001';

const SEED_USERS: { email: string; role: Role }[] = [
    { email: 'admin@example.com', role: 'ADMIN' },
    { email: 'intern@example.com', role: 'INTERN' },
    { email: 'extern@example.com', role: 'EXTERN' },
];

async function main() {
    if (process.env.NODE_ENV === 'production') {
        console.log('Seeding is not allowed in production mode.');
        process.exitCode = 1;
        return;
    }

    const password = process.env.SEED_PASSWORD ?? DEFAULT_SEED_PASSWORD;
    if (password.length < MIN_PASSWORD_LENGTH) {
        console.error(`SEED_PASSWORD must have at least ${MIN_PASSWORD_LENGTH} characters.`);
        process.exitCode = 1;
        return;
    }

    // Hash before the transaction (about 0.5 s each), one hash per user: each gets its own salt.
    const hasher = new PasswordHasher();
    const users = await Promise.all(
        SEED_USERS.map(async (user) => ({ ...user, passwordHash: await hasher.hash(password) }))
    );

    const seeded = await prisma.$transaction(async (tx) => {
        const internFolder = await tx.folder.upsert({
            where: { id: INTERN_FOLDER_ID },
            update: {},
            create: {
                id: INTERN_FOLDER_ID,
                name: 'Intern Folder',
                description: 'Folder for intern documents',
                type: 'INTERN',
            },
        });

        const externFolder = await tx.folder.upsert({
            where: { id: EXTERN_FOLDER_ID },
            update: {},
            create: {
                id: EXTERN_FOLDER_ID,
                name: 'Extern Folder',
                description: 'Folder for extern documents',
                type: 'EXTERN',
            },
        });

        const savedUsers: { id: string; email: string; role: Role }[] = [];
        for (const { email, role, passwordHash } of users) {
            savedUsers.push(
                await tx.user.upsert({
                    where: { email },
                    // update too: running the seed again resets the passwords to SEED_PASSWORD
                    update: { role, passwordHash },
                    create: { email, role, passwordHash },
                    // never print or return the hash
                    select: { id: true, email: true, role: true },
                })
            );
        }

        const extern = savedUsers.find((user) => user.role === 'EXTERN');
        if (!extern) throw new Error('Seed has no EXTERN user');

        await tx.folderAccess.upsert({
            where: { userId_folderId: { userId: extern.id, folderId: externFolder.id } },
            update: { mode: 'READ_ONLY' },
            create: { userId: extern.id, folderId: externFolder.id, mode: 'READ_ONLY' },
        });

        return { folders: [internFolder.name, externFolder.name], users: savedUsers };
    });

    console.table(seeded.users);
    console.log(`Folders: ${seeded.folders.join(', ')}`);
    console.log(process.env.SEED_PASSWORD ? 'Password: SEED_PASSWORD from .env' : `Password: ${DEFAULT_SEED_PASSWORD}`);
    console.log('Seed completed');
}

main()
    .catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
