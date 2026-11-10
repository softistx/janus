import { describe, expect, test } from 'bun:test';
import type { MemoryMail } from '@softistx/mail';
import {
	baseOptions,
	emailChange,
	reset,
	signIn,
	signInLink,
	stepUp,
	verification,
} from '../test/setup';
import { janusMail } from './janus-mail';
import type { JanusMail } from './types';

// A send may set the preheader of a default e-mail: the hidden line of the
// HTML and the first paragraph of the text. Left out, the catalogue's stays.

const hidden = (html: string): string =>
	html.match(/<div style="display:none;">([^<]*)/)?.[1] ?? '';

const invitation = {
	inviter: 'Grace Hopper',
	organization: 'Globex',
	link: 'https://acme.example/invitations/accept?token=tok-inv-1',
	expiresAt: new Date('2026-09-27T12:00:00Z'),
};

type Send = (
	mail: JanusMail<string>,
	locale: string,
	o: unknown,
) => Promise<unknown>;

/** The seven methods that take send options, with how each is called. */
const methods: readonly (readonly [string, Send])[] = [
	[
		'verifyEmail',
		(m, locale, o) =>
			m.verifyEmail(verification, { name: 'Ada', locale }, o as never),
	],
	[
		'resetPassword',
		(m, locale, o) =>
			m.resetPassword(reset, { name: 'Ada', locale }, o as never),
	],
	[
		'signInCode',
		(m, locale, o) => m.signInCode(signIn, { locale }, o as never),
	],
	[
		'magicLink',
		(m, locale, o) => m.magicLink(signInLink, { locale }, o as never),
	],
	[
		'changeEmail',
		(m, locale, o) =>
			m.changeEmail(emailChange, { name: 'Ada', locale }, o as never),
	],
	[
		'stepUp',
		(m, locale, o) => m.stepUp(stepUp, { name: 'Ada', locale }, o as never),
	],
	[
		'invitation',
		(m, locale, o) =>
			m.invitation(
				{ email: 'new@example.com', locale },
				invitation,
				o as never,
			),
	],
];

const brands = [
	['neutral', 'Acme'],
	['branded', { name: 'Acme', color: '#0a7d4f' }],
] as const;

async function sent(
	send: Send,
	locale: string,
	brand: unknown,
	sendOptions: unknown,
): Promise<MemoryMail> {
	const options = { ...baseOptions(), brand } as ReturnType<typeof baseOptions>;
	await send(
		janusMail(options) as unknown as JanusMail<string>,
		locale,
		sendOptions,
	);
	const [mail] = options.mailer.sent;
	if (mail === undefined) throw new Error('nothing was sent');
	return mail;
}

describe('the per-send preheader of the default e-mails', () => {
	const custom = 'Custom <preview> & more.';
	for (const [name, send] of methods) {
		for (const locale of ['en', 'fr']) {
			for (const [kind, brand] of brands) {
				test(`${name} (${locale}, ${kind}): replaces the catalogue's`, async () => {
					const before = await sent(send, locale, brand, undefined);
					const catalogue = before.text.split(/\n\s*\n/)[0] ?? '';
					expect(catalogue).not.toBe('');
					expect(hidden(before.html)).toStartWith(catalogue);

					const after = await sent(send, locale, brand, { preheader: custom });
					expect(hidden(after.html)).toStartWith(
						'Custom &lt;preview&gt; &amp; more.',
					);
					expect(after.text.split(/\n\s*\n/)[0]).toBe(custom);
					expect(after.html).not.toContain(catalogue);
					expect(after.text).not.toContain(catalogue);
				});
			}
		}
	}
});

describe('what the preheader leaves alone', () => {
	test.each([
		['blank', '  '],
		['not a string', 3],
	])('a %s preheader is a TypeError naming the method', async (_, value) => {
		const [, send] = methods[0] as (typeof methods)[number];
		await expect(
			sent(send, 'en', 'Acme', { preheader: value }),
		).rejects.toThrow(
			'janusMail.verifyEmail: preheader must be a non-empty string',
		);
	});

	test('a custom template is given the preheader and keeps its own output', async () => {
		const seen: unknown[] = [];
		const options = {
			...baseOptions(),
			templates: {
				verifyEmail: (variables: { preheader?: string }) => {
					seen.push(variables.preheader);
					return { subject: 's', html: '<p>h</p>', text: 't' };
				},
			},
		};
		await janusMail(options).verifyEmail(
			verification,
			{ name: 'Ada' },
			{ preheader: 'Hi' },
		);
		expect(seen).toEqual(['Hi']);
		expect(options.mailer.sent[0]?.html).toBe('<p>h</p>');
	});
});
