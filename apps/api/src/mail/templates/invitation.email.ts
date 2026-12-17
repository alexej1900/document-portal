import type { MailMessage } from '../mail.interface.js';

interface InvitationEmailParams {
    link: string;
    expiresAt: Date;
}

const escapeHtml = (value: string): string =>
    value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');

export function invitationEmail({ link, expiresAt }: InvitationEmailParams): Omit<MailMessage, 'to'> {
    const expires = expiresAt.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
    const safeLink = escapeHtml(link);

    return {
        subject: 'You are invited to Document Portal',
        text: [
            'You have been invited to Document Portal.',
            '',
            'Set your password here:',
            link,
            '',
            `The link works once and expires on ${expires}.`,
            'If you did not expect this email, you can ignore it.',
        ].join('\n'),
        html: `<p>You have been invited to Document Portal.</p>
                <p><a href="${safeLink}">Set your password</a></p>
                <p>The link works once and expires on ${expires}.</p>
                <p>If you did not expect this email, you can ignore it.</p>`,
    };
}
