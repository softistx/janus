import { describe, expect, test } from 'bun:test';
import { baseOptions } from '../test/setup';
import { janusMail } from './janus-mail';

// The notices of a social account linked to, or removed from, the account:
// sent on `user.socialLinked` and `user.socialUnlinked`, which carry the
// provider and the time but neither a name nor an address.

const ada = { name: 'Ada', email: 'ada@example.com', locale: 'fr' };
const when = '29 septembre 2026 à 09:12';

describe('janusMail().socialLinked', () => {
	test('tells the user, in their locale, which provider and when, with the secure link', async () => {
		const options = baseOptions();
		const mail = janusMail(options);

		await mail.socialLinked(ada, { provider: 'Google', when });

		const [sent] = options.mailer.sent;
		expect(options.mailer.sent).toHaveLength(1);
		expect(sent?.to).toBe(ada.email);
		expect(sent?.subject).toBe('Un compte Google a été lié à votre compte');
		for (const part of [sent?.html, sent?.text]) {
			expect(part).toContain('Ada');
			expect(part).toContain('Google');
			expect(part).toContain(when);
			expect(part).toContain('https://acme.example/account/security');
		}
	});

	test('in English', async () => {
		const options = baseOptions();
		await janusMail(options).socialLinked(
			{ ...ada, locale: 'en' },
			{ provider: 'GitHub', when: 'September 29, 2026 at 9:12 AM' },
		);
		const [sent] = options.mailer.sent;
		expect(sent?.subject).toBe('A GitHub account was linked to your account');
		expect(sent?.text).toContain('GitHub');
	});

	test('a wrong argument rejects with a TypeError naming the method', async () => {
		const mail = janusMail(baseOptions());
		const call = mail.socialLinked as unknown as (
			...args: unknown[]
		) => Promise<unknown>;
		await expect(call(ada, { when })).rejects.toThrow(
			'janusMail.socialLinked: provider must be a string',
		);
		await expect(call(ada, { provider: 'Google' })).rejects.toThrow(
			'janusMail.socialLinked: when must be a string',
		);
		await expect(
			call({ name: 'Ada' }, { provider: 'G', when }),
		).rejects.toThrow('janusMail.socialLinked: email must be a string');
	});
});

describe('janusMail().socialUnlinked', () => {
	test('tells the user which provider was removed and when', async () => {
		const options = baseOptions();
		await janusMail(options).socialUnlinked(ada, { provider: 'Google', when });

		const [sent] = options.mailer.sent;
		expect(sent?.to).toBe(ada.email);
		expect(sent?.subject).toBe(
			'Un compte Google a été dissocié de votre compte',
		);
		for (const part of [sent?.html, sent?.text]) {
			expect(part).toContain('Google');
			expect(part).toContain(when);
			expect(part).toContain('https://acme.example/account/security');
		}
	});

	test('in English', async () => {
		const options = baseOptions();
		await janusMail(options).socialUnlinked(
			{ ...ada, locale: 'en' },
			{ provider: 'GitHub', when: 'noon' },
		);
		expect(options.mailer.sent[0]?.subject).toBe(
			'A GitHub account was unlinked from your account',
		);
	});
});
