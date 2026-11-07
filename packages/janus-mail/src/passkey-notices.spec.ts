import { describe, expect, test } from 'bun:test';
import { baseOptions } from '../test/setup';
import { janusMail } from './janus-mail';

// The notices of a passkey added to, or removed from, the account: sent on
// `user.passkeyAdded` and `user.passkeyRemoved`, which carry the passkey (its
// credential id and the name the user gave it) and stamp the time.

const ada = { name: 'Ada', email: 'ada@example.com', locale: 'fr' };
const when = '29 septembre 2026 à 09:12';
const passkey = { credentialId: 'Y3JlZC1pZA', name: 'MacBook Touch ID' };

describe('janusMail().passkeyAdded', () => {
	test('tells the user, in their locale, which passkey and when, with the secure link', async () => {
		const options = baseOptions();
		await janusMail(options).passkeyAdded(ada, { passkey, when });

		const [sent] = options.mailer.sent;
		expect(options.mailer.sent).toHaveLength(1);
		expect(sent?.to).toBe(ada.email);
		expect(sent?.subject).toBe('Une clé d’accès a été ajoutée à votre compte');
		for (const part of [sent?.html, sent?.text]) {
			expect(part).toContain('Ada');
			expect(part).toContain('MacBook Touch ID');
			expect(part).toContain(when);
			expect(part).toContain('https://acme.example/account/security');
			// The credential id is never shown.
			expect(part).not.toContain(passkey.credentialId);
		}
	});

	test('in English', async () => {
		const options = baseOptions();
		await janusMail(options).passkeyAdded(
			{ ...ada, locale: 'en' },
			{ passkey, when: 'noon' },
		);
		const [sent] = options.mailer.sent;
		expect(sent?.subject).toBe('A passkey was added to your account');
		expect(sent?.text).toContain('MacBook Touch ID');
		expect(sent?.text).toContain('Not you? Secure your account now.');
	});

	test('a wrong argument rejects with a TypeError naming the method', async () => {
		const mail = janusMail(baseOptions());
		const call = mail.passkeyAdded as unknown as (
			...args: unknown[]
		) => Promise<unknown>;
		await expect(call(ada, { when })).rejects.toThrow(
			'janusMail.passkeyAdded: name must be a string',
		);
		await expect(call(ada, { passkey })).rejects.toThrow(
			'janusMail.passkeyAdded: when must be a string',
		);
		await expect(call({ name: 'Ada' }, { passkey, when })).rejects.toThrow(
			'janusMail.passkeyAdded: email must be a string',
		);
	});
});

describe('janusMail().passkeyRemoved', () => {
	test('tells the user which passkey was removed and when', async () => {
		const options = baseOptions();
		await janusMail(options).passkeyRemoved(ada, { passkey, when });

		const [sent] = options.mailer.sent;
		expect(sent?.to).toBe(ada.email);
		expect(sent?.subject).toBe(
			'Une clé d’accès a été supprimée de votre compte',
		);
		for (const part of [sent?.html, sent?.text]) {
			expect(part).toContain('MacBook Touch ID');
			expect(part).toContain(when);
			expect(part).toContain('https://acme.example/account/security');
			expect(part).not.toContain(passkey.credentialId);
		}
	});

	test('in English', async () => {
		const options = baseOptions();
		await janusMail(options).passkeyRemoved(
			{ ...ada, locale: 'en' },
			{ passkey, when: 'noon' },
		);
		expect(options.mailer.sent[0]?.subject).toBe(
			'A passkey was removed from your account',
		);
	});
});
