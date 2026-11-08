import { describe, expect, test } from 'bun:test';
import { baseOptions, verification } from '../test/setup';
import { janusMail } from './janus-mail';

// The default e-mails' visual-only parts must not leak into the text part,
// the invitation's expiry line is muted like the others', and a logo is
// header-sized.

const link = 'https://acme.example/invitations/accept?token=tok-inv-1';
const invitation = {
	inviter: 'Grace Hopper',
	organization: 'Globex',
	link,
	expiresAt: new Date('2026-09-30T11:00:00Z'),
};
const invitee = { email: 'new@example.com' };

async function sentInvitation(
	locale: string,
	brand: unknown = 'Acme',
): Promise<{ html: string; text: string }> {
	const options = { ...baseOptions(), brand } as ReturnType<typeof baseOptions>;
	await janusMail(options).invitation({ ...invitee, locale }, invitation);
	const [sent] = options.mailer.sent;
	return { html: sent?.html ?? '', text: sent?.text ?? '' };
}

describe('the text part of the default e-mails', () => {
	test.each(['en', 'fr'])(
		'invitation (%s): no bare brand line, no glyph line, the link once',
		async (locale) => {
			const { text } = await sentInvitation(locale);
			const lines = text.split('\n').map((line) => line.trim());
			expect(lines).not.toContain('Acme');
			expect(lines).not.toContain('→');
			expect(text.split(link)).toHaveLength(2);
			expect(text).not.toMatch(/button|bouton/);
		},
	);

	test('verification: starts with the preheader and the title, with the link once', async () => {
		const options = baseOptions();
		await janusMail(options).verifyEmail(verification, { name: 'Ada' });
		const [sent] = options.mailer.sent;
		const paragraphs = (sent?.text ?? '').split(/\n{2,}/);
		expect(paragraphs[1]).toBe('Confirm your e-mail address');
		expect(sent?.text).not.toContain('If the button does not work');
		expect(sent?.text).not.toContain('→');
	});
});

describe('the invitation e-mail', () => {
	test('its expiry line is muted like the other e-mails', async () => {
		const { html } = await sentInvitation('en');
		const line = html.match(/<p[^>]*>This invitation expires/)?.[0] ?? '';
		expect(line).toContain('nx-dark-text-muted-foreground');
		expect(line).toContain('color:#5f718a');
	});
});

describe('the brand logo', () => {
	test('is drawn at a header size, with an explicit height attribute', async () => {
		const { html } = await sentInvitation('en', {
			name: 'Acme',
			logoUrl: 'https://acme.example/logo.png',
		});
		const img = html.match(/<img[^>]*logo\.png[^>]*>/)?.[0] ?? '';
		expect(img).toContain('height="32"');
		expect(img).not.toContain('width="120"');
		expect(img).not.toContain('width:120px');
	});
});
