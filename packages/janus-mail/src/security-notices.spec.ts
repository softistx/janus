import { describe, expect, test } from 'bun:test';
import type { UserEvent } from '@softistx/janus';
import { baseOptions } from '../test/setup';
import { janusMail } from './janus-mail';
import {
	type SecurityNoticeAccount,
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

function wired(account: SecurityNoticeAccount | null = ada) {
	const options = baseOptions();
	const reads: string[] = [];
	const listener = securityNotices({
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
			'user.emailChanged',
			'user.recoveryCodesRegenerated',
			'user.socialLinked',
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
		expect(() => wire({ mail })).toThrow(
			'securityNotices: user must be a function',
		);
	});
});
