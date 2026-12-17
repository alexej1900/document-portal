import { createHash, randomBytes } from 'node:crypto';

/** 32 random bytes = 256 bits. base64url is safe in a URL without escaping. */
export function generateInvitationToken(): string {
    return randomBytes(32).toString('base64url');
}

/**A fast hash, the token is random, not a password. */
export function hashInvitationToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
}
