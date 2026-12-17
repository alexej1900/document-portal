import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

function scryptAsync(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(password, salt, keyLength, options, (error, derivedKey) => {
            if (error) reject(error);
            else resolve(derivedKey);
        });
    });
}

const ALGORITHM = 'scrypt';
const SALT_LENGTH = 16;
const KEY_LENGTH = 64;
// OWASP: N = 2^17, r = 8, p = 1 → about 128 MiB of memory per hash.
const LOG2_N = 17;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
// Node allows only 32 MiB by default; scrypt needs 128 * N * r bytes.
const MAX_MEMORY = 256 * 1024 * 1024;

@Injectable()
export class PasswordHasher {
    private options(logN: number, blockSize: number, parallelization: number): ScryptOptions {
        return { N: 2 ** logN, r: blockSize, p: parallelization, maxmem: MAX_MEMORY };
    }

    async hash(password: string): Promise<string> {
        const salt = randomBytes(SALT_LENGTH);
        const key = await scryptAsync(password, salt, KEY_LENGTH, this.options(LOG2_N, BLOCK_SIZE, PARALLELIZATION));

        return [ALGORITHM, LOG2_N, BLOCK_SIZE, PARALLELIZATION, salt.toString('base64'), key.toString('base64')].join(
            '$'
        );
    }

    async verify(password: string, stored: string): Promise<boolean> {
        const [algorithm, logN, blockSize, parallelization, salt, key, ...rest] = stored.split('$');
        if (algorithm !== ALGORITHM || !salt || !key || rest.length > 0) return false;

        const expected = Buffer.from(key, 'base64');
        try {
            const actual = await scryptAsync(
                password,
                Buffer.from(salt, 'base64'),
                expected.length,
                this.options(Number(logN), Number(blockSize), Number(parallelization))
            );
            return actual.length === expected.length && timingSafeEqual(actual, expected);
        } catch {
            // Broken or unsupported parameters in the stored string.
            return false;
        }
    }
}
