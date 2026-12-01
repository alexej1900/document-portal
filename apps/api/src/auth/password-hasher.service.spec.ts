import { describe, expect, it } from 'vitest';
import { PasswordHasher } from './password-hasher.service.js';

describe('PasswordHasher', () => {
    const hasher = new PasswordHasher();
    const password = 'correct horse battery staple';

    it('stores algorithm and parameters with the hash', async () => {
        const hash = await hasher.hash(password);

        expect(hash).toMatch(/^scrypt\$17\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
        expect(hash).not.toContain(password);
    });

    it('verifies the correct password', async () => {
        const hash = await hasher.hash(password);

        await expect(hasher.verify(password, hash)).resolves.toBe(true);
    });

    it('rejects a wrong password', async () => {
        const hash = await hasher.hash(password);

        await expect(hasher.verify('wrong password', hash)).resolves.toBe(false);
    });

    it('produces different hashes for the same password (random salt)', async () => {
        const [first, second] = await Promise.all([hasher.hash(password), hasher.hash(password)]);

        expect(first).not.toBe(second);
    });

    it.each(['', 'not-a-hash', 'bcrypt$17$8$1$c2FsdA==$a2V5', 'scrypt$99$8$1$c2FsdA==$a2V5', 'scrypt$17$8$1$c2FsdA=='])(
        'returns false instead of throwing for a malformed hash: %j',
        async (stored) => {
            await expect(hasher.verify(password, stored)).resolves.toBe(false);
        }
    );
});
