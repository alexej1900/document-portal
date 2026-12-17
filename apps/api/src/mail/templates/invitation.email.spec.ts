import { describe, expect, it } from 'vitest';
import { invitationEmail } from './invitation.email.js';

describe('invitationEmail', () => {
    const link = 'http://localhost:5173/invite/abc_123-XYZ';
    const expiresAt = new Date('2026-12-04T20:00:00Z');

    it('puts the link and the expiry into both text and html', () => {
        const email = invitationEmail({ link, expiresAt });

        expect(email.subject).toBe('You are invited to Document Portal');
        expect(email.text).toContain(link);
        expect(email.html).toContain(`href="${link}"`);
        expect(email.text).toContain('2026-12-04 20:00 UTC');
    });

    it('escapes html in the link', () => {
        const email = invitationEmail({ link: 'http://x/"><script>', expiresAt });

        expect(email.html).not.toContain('<script>');
        expect(email.html).toContain('&quot;&gt;&lt;script&gt;');
    });
});
