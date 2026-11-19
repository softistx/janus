import { describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { type ClaimPolicy, connectionIdentity } from './claims';

const base: ClaimPolicy = { domains: ['acme.test', 'bücher.example'] };
const map = (policy: ClaimPolicy, claims: Record<string, unknown>) =>
	connectionIdentity(
		policy,
		{ iss: 'i', aud: 'a', sub: 'u1', ...claims } as never,
		'exchange',
	);

describe('connectionIdentity: names and account', () => {
	test('the account is sub, nothing else', () => {
		expect(
			map(base, { sub: 'abc', email: 'x@acme.test', preferred_username: 'y' })
				.accountId,
		).toBe('abc');
	});

	test('a missing or non-string sub is refused', () => {
		for (const sub of [undefined, '', 7]) {
			expect(() => map(base, { sub })).toThrow(SocialError);
		}
	});

	test('fills name and picture from the standard claims', () => {
		expect(
			map(base, { name: 'Ada', picture: 'https://p.test/a.png' }),
		).toMatchObject({
			name: 'Ada',
			picture: 'https://p.test/a.png',
		});
		expect('name' in map(base, { name: 3 })).toBe(false);
	});

	test('reads the claim names the connection configures', () => {
		const policy: ClaimPolicy = {
			...base,
			claims: {
				email: 'mail',
				emailVerified: 'mail_ok',
				name: 'display',
				picture: 'avatar',
			},
		};
		const claims = {
			email: 'ignored@evil.test',
			email_verified: true,
			mail: 'ada@acme.test',
			mail_ok: true,
			display: 'Ada L.',
			avatar: 'https://p.test/b.png',
		};
		expect(map(policy, claims)).toEqual({
			accountId: 'u1',
			email: 'ada@acme.test',
			emailVerified: true,
			name: 'Ada L.',
			picture: 'https://p.test/b.png',
		});
		expect(map(policy, { ...claims, mail_ok: false }).emailVerified).toBe(
			false,
		);
	});
});
