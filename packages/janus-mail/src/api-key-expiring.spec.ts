import { describe, expect, test } from 'bun:test';
import { MailRefused } from '@softistx/mail';
import { baseOptions } from '../test/setup';
import { formatExpiresOn } from './api-key-mail';
import { janusMail } from './janus-mail';

// The warning a daily sweep sends over `auth.apiKeys.expiring({ within: '7d' })`:
// the key as the sweep answered it (an `ApiKey`, with its hint), the display
// name of the place it is bound to, and the page where the keys are managed.

const ada = { name: 'Ada', email: 'ada@example.com', locale: 'fr' };
const key = {
	id: '0192ab',
	hint: 'sl_0192ab…',
	name: 'CI deploy',
	expiresAt: new Date('2026-10-04T11:00:00Z'),
};
const expiring = {
	key,
	place: 'Globex',
	link: 'https://acme.example/account?tab=api-keys',
};

/** The method, untyped, to reach the refusals from JavaScript. */
function untyped(mail: ReturnType<typeof janusMail>) {
	return mail.apiKeyExpiring as unknown as (
		...args: unknown[]
	) => Promise<unknown>;
}

describe('janusMail().apiKeyExpiring', () => {
	test('tells the user, in their locale, which key, where, and on which day, with the link', async () => {
		const options = baseOptions();
		await janusMail(options).apiKeyExpiring(ada, expiring);

		const [sent] = options.mailer.sent;
		expect(options.mailer.sent).toHaveLength(1);
		expect(sent?.to).toBe(ada.email);
		expect(sent?.subject).toBe(
			'Votre clé d’API CI deploy expire le 4 octobre 2026',
		);
		for (const part of [sent?.html, sent?.text]) {
			expect(part).toContain('Ada');
			expect(part).toContain('CI deploy');
			expect(part).toContain('Globex');
			expect(part).toContain('4 octobre 2026');
			expect(part).toContain('https://acme.example/account?tab=api-keys');
			// The hint is never shown.
			expect(part).not.toContain('sl_0192ab');
		}
		expect(sent?.text).toContain('Gérer mes clés d’API');
	});

	test('in English', async () => {
		const options = baseOptions();
		await janusMail(options).apiKeyExpiring({ ...ada, locale: 'en' }, expiring);
		const [sent] = options.mailer.sent;
		expect(sent?.subject).toBe(
			'Your API key CI deploy expires on October 4, 2026',
		);
		expect(sent?.text).toContain(
			'Your API key CI deploy for Globex on Acme expires on October 4, 2026.',
		);
		expect(sent?.text).toContain('Manage my API keys');
	});

	test('writes the day in options.timeZone, UTC by default', async () => {
		const late = {
			...expiring,
			key: { ...key, expiresAt: new Date('2026-10-04T23:30:00Z') },
		};
		const utc = baseOptions();
		await janusMail(utc).apiKeyExpiring(ada, late);
		expect(utc.mailer.sent[0]?.subject).toContain('4 octobre 2026');

		const paris = baseOptions();
		await janusMail(paris).apiKeyExpiring(ada, late, {
			timeZone: 'Europe/Paris',
		});
		expect(paris.mailer.sent[0]?.subject).toContain('5 octobre 2026');
	});

	test('options.expiresOn and options.preheader replace the defaults', async () => {
		const options = baseOptions();
		await janusMail(options).apiKeyExpiring(ada, expiring, {
			expiresOn: 'dimanche 4 octobre',
			preheader: 'Plus que 7 jours.',
		});
		const [sent] = options.mailer.sent;
		expect(sent?.subject).toBe(
			'Votre clé d’API CI deploy expire le dimanche 4 octobre',
		);
		expect(sent?.text).toStartWith('Plus que 7 jours.');
	});

	test('a wrong argument rejects with a TypeError naming the method and the field', async () => {
		const call = untyped(janusMail(baseOptions()));
		const cases: [unknown[], string][] = [
			[[{ name: 'Ada' }, expiring], 'email must be a string'],
			[[{ email: ada.email }, expiring], 'name must be a string'],
			[[ada, { ...expiring, key: undefined }], 'key.name must be a string'],
			[[ada, { ...expiring, place: undefined }], 'place must be a string'],
			[[ada, { ...expiring, link: 42 }], 'link must be a string'],
			[
				[ada, { ...expiring, key: { ...key, expiresAt: '2026-10-04' } }],
				'expiresAt must be a Date',
			],
			[
				[ada, { ...expiring, key: { ...key, expiresAt: new Date('x') } }],
				'expiresAt must be a Date',
			],
			[[ada, expiring, { expiresOn: 4 }], 'expiresOn must be a string'],
			[[ada, expiring, { timeZone: 1 }], 'timeZone must be a string'],
			[
				[ada, expiring, { timeZone: 'Mars/Olympus' }],
				'timeZone must be an IANA time zone',
			],
			[
				[ada, expiring, { preheader: ' ' }],
				'preheader must be a non-empty string',
			],
		];
		for (const [args, message] of cases) {
			const rejected = await call(...args).catch((error: unknown) => error);
			expect(rejected).toBeInstanceOf(TypeError);
			expect((rejected as TypeError).message).toBe(
				`janusMail.apiKeyExpiring: ${message}`,
			);
		}
	});

	test('a key already lapsed is refused, by the clock given to janusMail()', async () => {
		const options = baseOptions();
		const call = untyped(janusMail(options));
		await expect(
			call(ada, {
				...expiring,
				key: { ...key, expiresAt: new Date('2026-09-27T11:00:00Z') },
			}),
		).rejects.toThrow(
			'janusMail.apiKeyExpiring: expiresAt is past — the key has already lapsed',
		);
		expect(options.mailer.sent).toHaveLength(0);
	});

	test('a link that is not http(s) or mailto: is refused by the renderer', async () => {
		const options = baseOptions();
		await expect(
			janusMail(options).apiKeyExpiring(ada, {
				...expiring,
				link: 'javascript:alert(1)',
			}),
		).rejects.toBeInstanceOf(MailRefused);
		expect(options.mailer.sent).toHaveLength(0);
	});

	test('a template of your own is given the variables', async () => {
		const seen: Record<string, string>[] = [];
		const options = {
			...baseOptions(),
			templates: {
				apiKeyExpiring: (variables: Record<string, string>) => {
					seen.push(variables);
					return { subject: 's', html: '<p>h</p>', text: 't' };
				},
			},
		};
		await janusMail(options).apiKeyExpiring(ada, expiring);
		expect(seen[0]).toMatchObject({
			brand: 'Acme',
			name: 'Ada',
			keyName: 'CI deploy',
			place: 'Globex',
			expiresOn: '4 octobre 2026',
			link: expiring.link,
			locale: 'fr',
		});
	});
});

describe('formatExpiresOn', () => {
	test('a long date in the locale and the time zone', () => {
		const at = new Date('2026-11-20T23:30:00Z');
		expect(formatExpiresOn(at, 'en')).toBe('November 20, 2026');
		expect(formatExpiresOn(at, 'fr', 'Europe/Paris')).toBe('21 novembre 2026');
	});
});
