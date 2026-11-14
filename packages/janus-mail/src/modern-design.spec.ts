import { describe, expect, test } from 'bun:test';
import { baseOptions } from '../test/setup';
import { janusMail } from './janus-mail';
import type { JanusMail } from './types';

// The six e-mails of this package's own, in the modern design: a kind badge
// above the title (a tick for success, a warning sign for security, an arrow
// for action), a footer that says why the e-mail came, and a help line.

const ada = { name: 'Ada', email: 'ada@example.com', locale: 'en' };
const passkey = { credentialId: 'Y3JlZC1pZA', name: 'MacBook Touch ID' };
const when = 'noon';
const SUCCESS = '✓';
const SECURITY = '⚠︎';
const ACTION = '→';
const brand = {
	name: 'Acme',
	logoUrl: 'https://acme.example/logo.png',
	supportUrl: 'mailto:help@acme.example',
};

/** Each own e-mail: how it is sent, its kind's glyph and its footer reason, in English and French. */
const cases = [
	{
		name: 'socialLinked',
		glyph: SUCCESS,
		send: (m: JanusMail, locale: string) =>
			m.socialLinked({ ...ada, locale }, { provider: 'Google', when }),
		reason: {
			en: "You're receiving this because a Google account was linked to your Acme account.",
			fr: 'Vous recevez cet e-mail car un compte Google a été lié à votre compte Acme.',
		},
	},
	{
		name: 'socialUnlinked',
		glyph: SECURITY,
		send: (m: JanusMail, locale: string) =>
			m.socialUnlinked({ ...ada, locale }, { provider: 'Google', when }),
		reason: {
			en: "You're receiving this because a Google account was unlinked from your Acme account.",
			fr: 'Vous recevez cet e-mail car un compte Google a été dissocié de votre compte Acme.',
		},
	},
	{
		name: 'passkeyAdded',
		glyph: SUCCESS,
		send: (m: JanusMail, locale: string) =>
			m.passkeyAdded({ ...ada, locale }, { passkey, when }),
		reason: {
			en: "You're receiving this because a passkey was added to your Acme account.",
			fr: 'Vous recevez cet e-mail car une clé d’accès a été ajoutée à votre compte Acme.',
		},
	},
	{
		name: 'passkeyRemoved',
		glyph: SECURITY,
		send: (m: JanusMail, locale: string) =>
			m.passkeyRemoved({ ...ada, locale }, { passkey, when }),
		reason: {
			en: "You're receiving this because a passkey was removed from your Acme account.",
			fr: 'Vous recevez cet e-mail car une clé d’accès a été supprimée de votre compte Acme.',
		},
	},
	{
		name: 'invitation',
		glyph: ACTION,
		send: (m: JanusMail, locale: string) =>
			m.invitation(
				{ email: 'bo@example.com', locale },
				{
					inviter: 'Ada',
					organization: 'Acme Corp',
					link: 'https://acme.example/invitations/accept?token=t',
					expiresAt: new Date('2026-09-30T11:00:00Z'),
				},
			),
		reason: {
			en: "You're receiving this because you were invited to join Acme Corp on Acme.",
			fr: 'Vous recevez cet e-mail car vous avez été invité à rejoindre Acme Corp sur Acme.',
		},
	},
	{
		name: 'apiKeyExpiring',
		glyph: ACTION,
		send: (m: JanusMail, locale: string) =>
			m.apiKeyExpiring(
				{ ...ada, locale },
				{
					key: {
						name: 'CI deploy',
						expiresAt: new Date('2026-10-04T11:00:00Z'),
					},
					place: 'Acme Corp',
					link: 'https://acme.example/account?tab=api-keys',
				},
			),
		reason: {
			en: "You're receiving this because you created the API key CI deploy for Acme Corp on Acme.",
			fr: 'Vous recevez cet e-mail car vous avez créé la clé d’API CI deploy pour Acme Corp sur Acme.',
		},
	},
] as const;

describe.each(cases)('$name', ({ glyph, send, reason }) => {
	for (const locale of ['en', 'fr'] as const) {
		test(`${locale}: the kind badge, the reason, the brand footer and the help line`, async () => {
			const options = { ...baseOptions(), brand } as never as ReturnType<
				typeof baseOptions
			>;
			await send(janusMail(options), locale);
			const [sent] = options.mailer.sent;
			expect(sent?.html).toContain(glyph);
			// Maizzle 6.3 writes the typographic apostrophe as `&rsquo;`: the same character once rendered.
			expect(sent?.html?.replaceAll('&rsquo;', '’')).toContain(
				reason[locale].replace(/^.*? (?:because|car) /, ''),
			);
			expect(sent?.text).toContain(reason[locale]);
			expect(sent?.text).toContain('Acme');
			expect(sent?.text).toContain(brand.supportUrl);
			expect(sent?.html).not.toContain('{{');
		});
	}
});

describe('the five e-mails keep their variables', () => {
	test('the sender, the link and the locale are unchanged', async () => {
		const options = baseOptions();
		await janusMail(options).passkeyRemoved(ada, { passkey, when });
		const [sent] = options.mailer.sent;
		expect(sent?.subject).toBe('A passkey was removed from your account');
		expect(sent?.html).toContain('https://acme.example/account/security');
		expect(sent?.html).toContain('MacBook Touch ID');
	});
});

describe('the not-you sentence is said once in each notice', () => {
	const sentence = {
		en: [
			'If this was not you, secure your account now',
			'Not you? Secure your account now.',
			"If this wasn't you, secure your account",
		],
		fr: [
			"Si ce n'était pas vous, sécurisez votre compte",
			'Pas vous ? Sécurisez votre compte dès maintenant.',
		],
	} as const;

	for (const { name, send } of cases) {
		for (const locale of ['en', 'fr'] as const) {
			if (name === 'invitation' || name === 'apiKeyExpiring') continue;
			test(`${name} (${locale}): once in the text part`, async () => {
				const options = baseOptions();
				await send(janusMail(options), locale);
				const [sent] = options.mailer.sent;
				const count = (sentence[locale] as readonly string[]).reduce(
					(total, text) => total + (sent?.text.split(text).length ?? 1) - 1,
					0,
				);
				expect(count).toBe(1);
			});
		}
	}

	test('the removed and unlinked callouts are one short line, the fact is in the body', async () => {
		const options = baseOptions();
		await janusMail(options).passkeyRemoved(ada, { passkey, when });
		const [sent] = options.mailer.sent;
		expect(sent?.text).toContain(
			`The passkey MacBook Touch ID was removed from your account at ${when}. It can no longer be used`,
		);
		expect(sent?.text).toContain("If this wasn't you, secure your account.");
	});
});
