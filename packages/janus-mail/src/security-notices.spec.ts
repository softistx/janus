import { describe, expect, test } from 'bun:test';
import type { UserEvent } from '@softistx/janus';
import { baseOptions } from '../test/setup';
import { janusMail } from './janus-mail';
import {
	type SecurityNoticeAccount,
	type SecurityNoticesOptions,
	securityNotices,
} from './security-notices';

// The listener of `janus({ events })` that sends the security notices: an
// event names the user by id, `user` reads the recipient back.

const occurredAt = new Date('2026-09-29T09:12:00Z');
const ada: SecurityNoticeAccount = {
	name: 'Ada',
	email: 'ada@example.com',
	locale: 'fr',
	recoveryCodesLeft: 7,
};

const eventOf = (
	type: UserEvent['type'],
	extras: Partial<UserEvent> = {},
): UserEvent => ({
	id: 'evt-1',
	type,
	occurredAt,
	userId: 'user-1',
	userType: 'user',
	...extras,
});

function wired(
	account: SecurityNoticeAccount | null = ada,
	extra: Partial<SecurityNoticesOptions> = {},
) {
	const options = baseOptions();
	const reads: string[] = [];
	const listener = securityNotices({
		...extra,
		mail: janusMail(options),
		user: (id) => {
			reads.push(id);
			return account;
		},
	});
	return {
		listener,
		reads,
		get sent() {
			return options.mailer.sent;
		},
	};
}

describe('securityNotices()', () => {
	test.each([
		['user.passwordChanged', 'Votre mot de passe a été modifié'],
		['user.passwordReset', 'Votre mot de passe a été modifié'],
		['user.secondFactorEnabled', undefined],
		['user.secondFactorDisabled', undefined],
	] as const)(
		'%s sends its notice to the account, in its language',
		async (type, subject) => {
			const w = wired();
			const { listener, reads } = w;
			await listener(eventOf(type));
			expect(reads).toEqual(['user-1']);
			expect(w.sent).toHaveLength(1);
			expect(w.sent[0]?.to).toBe('ada@example.com');
			expect(w.sent[0]?.text).toContain('Ada');
			expect(w.sent[0]?.text).toContain(
				'https://acme.example/account/security',
			);
			if (subject !== undefined) expect(w.sent[0]?.subject).toBe(subject);
		},
	);

	test('the second factor events send different notices', async () => {
		const w = wired();
		const { listener } = w;
		await listener(eventOf('user.secondFactorEnabled'));
		await listener(eventOf('user.secondFactorDisabled'));
		expect(w.sent).toHaveLength(2);
		expect(w.sent[0]?.subject).not.toBe(w.sent[1]?.subject);
	});

	test('a recovery code used says when, in the account language, and the codes left', async () => {
		const w = wired();
		const { listener } = w;
		await listener(eventOf('user.recoveryCodeUsed'));
		expect(w.sent).toHaveLength(1);
		expect(w.sent[0]?.to).toBe('ada@example.com');
		expect(w.sent[0]?.text).toContain('29 septembre 2026');
		expect(w.sent[0]?.text).toContain('7');
	});

	test('in English for an English account', async () => {
		const w = wired({ ...ada, locale: 'en' });
		const { listener } = w;
		await listener(eventOf('user.recoveryCodeUsed'));
		expect(w.sent[0]?.text).toContain('September 29, 2026');
	});

	test('a locale the mail is not built in falls back, for the notice and its time', async () => {
		const w = wired({ ...ada, locale: 'de' });
		const { listener } = w;
		await listener(eventOf('user.recoveryCodeUsed'));
		expect(w.sent[0]?.text).toContain('September 29, 2026');
	});

	test('the time of an unsupported locale follows the configured fallbackLocale', async () => {
		const options = { ...baseOptions(), fallbackLocale: 'fr' as const };
		const listener = securityNotices({
			mail: janusMail(options),
			user: () => ({ ...ada, locale: 'de' }),
			when: (at, locale) => `${locale}:${at.toISOString()}`,
		});
		await listener(eventOf('user.recoveryCodeUsed'));
		expect(options.mailer.sent[0]?.text).toContain(
			'fr:2026-09-29T09:12:00.000Z',
		);
	});

	test('`when` writes the time itself', async () => {
		const options = baseOptions();
		const listener = securityNotices({
			mail: janusMail(options),
			user: () => ada,
			when: (at, locale) => `${locale}:${at.toISOString()}`,
		});
		await listener(eventOf('user.recoveryCodeUsed'));
		expect(options.mailer.sent[0]?.text).toContain(
			'fr:2026-09-29T09:12:00.000Z',
		);
	});

	test('a throwing `when` stops only the notices that print a time', async () => {
		const throwing = (): string => {
			throw new Error('when failed');
		};
		const w = wired(ada, { when: throwing });
		await w.listener(eventOf('user.passwordChanged'));
		await w.listener(eventOf('user.passwordReset'));
		await w.listener(eventOf('user.secondFactorEnabled'));
		await w.listener(eventOf('user.secondFactorDisabled'));
		await w.listener(
			eventOf('user.emailChanged', { formerEmail: 'old@example.com' }),
		);
		expect(w.sent).toHaveLength(5);
		await expect(w.listener(eventOf('user.recoveryCodeUsed'))).rejects.toThrow(
			'when failed',
		);
	});

	describe('sends nothing', () => {
		test('for a first password', async () => {
			const w = wired();
			const { listener, reads } = w;
			await listener(eventOf('user.passwordChanged', { first: true }));
			expect(w.sent).toHaveLength(0);
			expect(reads).toEqual([]);
		});

		test('a password change that is not a first one is sent', async () => {
			const w = wired();
			const { listener } = w;
			await listener(eventOf('user.passwordChanged', { first: false }));
			expect(w.sent).toHaveLength(1);
		});

		test.each([
			'user.created',
			'user.emailVerified',
			'user.recoveryCodesRegenerated',
			'user.passkeyCloneSuspected',
			'user.avatarChanged',
			'user.deleted',
		] as const)('for %s, without reading the user', async (type) => {
			const w = wired();
			const { listener, reads } = w;
			await listener(eventOf(type));
			expect(w.sent).toHaveLength(0);
			expect(reads).toEqual([]);
		});

		test('for an unknown user', async () => {
			const w = wired(null);
			const { listener } = w;
			for (const type of [
				'user.passwordReset',
				'user.secondFactorEnabled',
				'user.recoveryCodeUsed',
			] as const) {
				await listener(eventOf(type));
			}
			expect(w.sent).toHaveLength(0);
		});

		test('for a recovery code used when no count is known', async () => {
			const w = wired({ ...ada, recoveryCodesLeft: null });
			const { listener } = w;
			await listener(eventOf('user.recoveryCodeUsed'));
			expect(w.sent).toHaveLength(0);
		});
	});

	test('a mail that fails rejects with the mailer failure', async () => {
		const options = baseOptions();
		const mail = janusMail(options);
		const listener = securityNotices({
			mail: {
				...mail,
				passwordChanged: () => Promise.reject(new Error('down')),
			},
			user: () => ada,
		});
		await expect(listener(eventOf('user.passwordReset'))).rejects.toThrow(
			'down',
		);
	});

	test('a wrong option is a TypeError, thrown at wiring', () => {
		const mail = janusMail(baseOptions());
		const wire = securityNotices as unknown as (o: unknown) => unknown;
		expect(() => wire({ user: () => ada })).toThrow(
			'securityNotices: mail must be a janusMail()',
		);
		expect(() => wire({ mail: {}, user: () => ada })).toThrow(
			'securityNotices: mail must be a janusMail()',
		);
		expect(() => wire({ mail })).toThrow(
			'securityNotices: user must be a function',
		);
	});
});

describe('the events beyond the password and the second factor', () => {
	test('user.emailChanged tells the former address, naming the new one', async () => {
		const w = wired({ ...ada, email: 'ada@new.example' });
		await w.listener(
			eventOf('user.emailChanged', { formerEmail: 'ada@old.example' }),
		);
		expect(w.sent).toHaveLength(1);
		expect(w.sent[0]?.to).toBe('ada@old.example');
		expect(w.sent[0]?.text).toContain('ada@new.example');
	});

	test('user.emailChanged for a user who had no address sends nothing', async () => {
		for (const extras of [{ formerEmail: null }, {}]) {
			const w = wired();
			await w.listener(eventOf('user.emailChanged', extras));
			expect(w.sent).toHaveLength(0);
		}
	});

	test('user.newDeviceSignedIn sends newSignIn with the device `device` names and the time', async () => {
		const w = wired(ada, {
			device: () => ({ device: 'Firefox sur macOS', location: 'Douala' }),
		});
		await w.listener(eventOf('user.newDeviceSignedIn', { sessionId: 's1' }));
		expect(w.sent).toHaveLength(1);
		expect(w.sent[0]?.to).toBe('ada@example.com');
		expect(w.sent[0]?.text).toContain('Firefox sur macOS');
		expect(w.sent[0]?.text).toContain('Douala');
		expect(w.sent[0]?.text).toContain('29 septembre 2026');
	});

	test('user.newDeviceSignedIn without a location says it is unknown', async () => {
		const w = wired(ada, { device: async () => ({ device: 'Chrome' }) });
		await w.listener(eventOf('user.newDeviceSignedIn'));
		expect(w.sent[0]?.text).toContain('Inconnu');
	});

	test('user.newDeviceSignedIn sends nothing without `device`, or when it answers null', async () => {
		const without = wired();
		await without.listener(eventOf('user.newDeviceSignedIn'));
		expect(without.sent).toHaveLength(0);
		const unknown = wired(ada, { device: () => null });
		await unknown.listener(eventOf('user.newDeviceSignedIn'));
		expect(unknown.sent).toHaveLength(0);
	});

	test('user.socialLinked and user.socialUnlinked name the provider and the time', async () => {
		const w = wired();
		await w.listener(eventOf('user.socialLinked', { provider: 'google' }));
		await w.listener(eventOf('user.socialUnlinked', { provider: 'github' }));
		expect(w.sent).toHaveLength(2);
		expect(w.sent[0]?.text).toContain('Google');
		expect(w.sent[0]?.text).toContain('29 septembre 2026');
		expect(w.sent[1]?.text).toContain('Github');
		expect(w.sent[0]?.subject).not.toBe(w.sent[1]?.subject);
	});

	test('`providerLabel` writes the provider name', async () => {
		const w = wired(ada, { providerLabel: () => 'GitHub' });
		await w.listener(eventOf('user.socialLinked', { provider: 'github' }));
		expect(w.sent[0]?.text).toContain('GitHub');
	});

	test('a social event with no provider sends nothing', async () => {
		const w = wired();
		await w.listener(eventOf('user.socialLinked'));
		await w.listener(eventOf('user.socialUnlinked'));
		expect(w.sent).toHaveLength(0);
	});

	test('user.passkeyAdded and user.passkeyRemoved name the passkey, never its id', async () => {
		const w = wired();
		const passkey = { credentialId: 'cred-secret-id', name: 'Clé du bureau' };
		await w.listener(eventOf('user.passkeyAdded', { passkey }));
		await w.listener(eventOf('user.passkeyRemoved', { passkey }));
		expect(w.sent).toHaveLength(2);
		for (const mail of w.sent) {
			expect(mail.text).toContain('Clé du bureau');
			expect(mail.text).not.toContain('cred-secret-id');
			expect(mail.html).not.toContain('cred-secret-id');
		}
		expect(w.sent[0]?.subject).not.toBe(w.sent[1]?.subject);
	});

	test('a passkey event with no passkey sends nothing', async () => {
		const w = wired();
		await w.listener(eventOf('user.passkeyAdded'));
		expect(w.sent).toHaveLength(0);
	});

	test('an unknown user gets none of them', async () => {
		const w = wired(null, { device: () => ({ device: 'Chrome' }) });
		for (const event of [
			eventOf('user.emailChanged', { formerEmail: 'a@old.example' }),
			eventOf('user.newDeviceSignedIn'),
			eventOf('user.socialLinked', { provider: 'google' }),
			eventOf('user.passkeyAdded', {
				passkey: { credentialId: 'c', name: 'k' },
			}),
		]) {
			await w.listener(event);
		}
		expect(w.sent).toHaveLength(0);
	});
});
