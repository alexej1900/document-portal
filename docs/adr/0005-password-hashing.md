# 5. Password hashing and invitation tokens

- **Status:** Accepted
- **Date:** 2026-12-17
- **Deciders:** Aliaksei Badnarchuk

## Context

Users do not register themselves. An admin invites a user by email, and the user sets a password through a one-time link. So we need:

1. A way to store passwords that stays safe if the database leaks.
2. Invitation links that cannot be guessed, work once, and expire.

Options considered for password hashing:

1. **bcrypt** — widely used, but limits passwords to 72 bytes and is not memory-hard.
2. **argon2id** (`argon2` package) — first choice of OWASP, but a native module: it needs a build script allowed in `allowBuilds` and a compiler on Windows.
3. **scrypt** from `node:crypto` — memory-hard, recommended by OWASP when argon2id is not available, built into Node, no dependency.
4. **`@nestjs/authentication`** — official NestJS package with a scrypt `PasswordHasher`, but still 0.x (0.1.8 when this was decided).

## Decision

**Passwords** are hashed with scrypt from `node:crypto` in our own `PasswordHasher` (`src/auth/`):

- Parameters as recommended by OWASP: `N = 2^17`, `r = 8`, `p = 1`, 64-byte key, 16-byte random salt per password.
- `maxmem` is set to 256 MiB: scrypt needs `128 * N * r` = 128 MiB, and Node allows only 32 MiB by default.
- Stored format: `scrypt$17$8$1$<salt base64>$<hash base64>`. `verify` reads the parameters from the stored string, so the parameters can be raised later without breaking existing passwords.
- Comparison with `timingSafeEqual`. A malformed stored hash returns `false`, never throws.
- Password length: 12 to 128 characters. 12 because there is no second factor yet. The maximum stops very long inputs from tying up the hasher.
- Hashing runs before the database transaction, so a slow hash does not hold a pooled connection.

**Invitation tokens:**

- 32 random bytes (`randomBytes`), encoded as base64url for the link.
- Only `sha256(token)` is stored (`invitations.token_hash`, unique). A fast hash is enough because the token is random (256 bits), not chosen by a person, and a deterministic hash allows lookup with `findUnique`.
- Valid for 72 hours and once. A new invitation for the same user closes older unused ones.
- Unknown, used and expired tokens all get the same `400 Invitation is invalid or expired`.
- The token is marked as used with one conditional `UPDATE … WHERE used_at IS NULL AND expires_at > now`. Of two parallel requests with the same token, only one sets the password.
- The token is sent in the request body (`POST /invitations/accept`), never in an API URL, so it does not end up in server or proxy logs.

**Email** is sent after the database transaction commits, through the `MAILER` token (Nodemailer, Mailpit locally).

## Consequences

**Positive**

- A leaked database gives neither passwords nor working invitation links.
- No native dependency: installs the same way on Windows, in CI and in Docker.
- Parameters can be raised later; old hashes still verify.
- Double use of a token is prevented by the database, not by application code.

**Negative**

- Each hash takes about 0.5 s and 128 MiB of memory. Many parallel logins could exhaust memory on a small server, so login needs rate limiting (planned with the throttler).
- Hashing code of our own is more code to maintain and test than a library call.
- If sending the email fails after the commit, the invitation exists but the user never gets the link. The admin has to invite again (which closes the old link).

**Revisit when**

- Memory or CPU on the server becomes a problem under login load: lower the parameters or move to argon2id.
- `@nestjs/authentication` reaches 1.0: consider replacing our hasher.
- Emails need to be reliable: introduce an outbox table and send emails from a background worker with retries.
- A second factor (MFA) is added: the minimum password length can be reviewed.
