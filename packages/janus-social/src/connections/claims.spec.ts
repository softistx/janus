import { describe, expect, test } from 'bun:test';
import { type ClaimPolicy, connectionIdentity } from './claims';

// Stored records hold the form checkConnection writes: lowercase, punycode.
const base: ClaimPolicy = { domains: ['acme.test', 'xn--bcher-kva.example'] };
const map = (policy: ClaimPolicy, claims: Record<string, unknown>) =>
	connectionIdentity(
		policy,
		{ iss: 'i', aud: 'a', sub: 'u1', ...claims } as never,
		'exchange',
	);
const verified = { email: 'ada@acme.test', email_verified: true };

describe('connectionIdentity: claimAndDomain (default)', () => {
	test('verifies when the claim is true and the domain is listed', () => {
		expect(map(base, verified)).toMatchObject({
			accountId: 'u1',
			email: 'ada@acme.test',
			emailVerified: true,
		});
	});

	test('does not verify an unlisted domain, claim or not', () => {
		const other = { ...verified, email: 'ada@evil.test' };
		expect(map(base, other)).toMatchObject({
			email: 'ada@evil.test',
			emailVerified: false,
		});
	});

	test('does not verify a listed domain whose claim is false or absent', () => {
		expect(
			map(base, { ...verified, email_verified: false }).emailVerified,
		).toBe(false);
		expect(map(base, { email: 'ada@acme.test' }).emailVerified).toBe(false);
	});

	test('accepts the string "true", ignores other non-booleans', () => {
		expect(
			map(base, { ...verified, email_verified: 'true' }).emailVerified,
		).toBe(true);
		expect(map(base, { ...verified, email_verified: 1 }).emailVerified).toBe(
			false,
		);
	});
});

describe('connectionIdentity: domain', () => {
	const policy: ClaimPolicy = { ...base, emailTrust: 'domain' };

	test('verifies a listed domain whatever email_verified says', () => {
		expect(map(policy, { email: 'ada@acme.test' }).emailVerified).toBe(true);
		expect(
			map(policy, { ...verified, email_verified: false }).emailVerified,
		).toBe(true);
	});

	test('does not verify an unlisted domain, even with a true claim', () => {
		expect(
			map(policy, { ...verified, email: 'ada@evil.test' }).emailVerified,
		).toBe(false);
	});
});

describe('connectionIdentity: claim', () => {
	const policy: ClaimPolicy = { ...base, emailTrust: 'claim' };

	test('verifies on the claim alone, outside the domains', () => {
		expect(
			map(policy, { ...verified, email: 'ada@evil.test' }).emailVerified,
		).toBe(true);
	});

	test('does not verify without the claim', () => {
		expect(map(policy, { email: 'ada@acme.test' }).emailVerified).toBe(false);
		expect(
			map(policy, { ...verified, email_verified: false }).emailVerified,
		).toBe(false);
	});
});

describe('connectionIdentity: addresses', () => {
	test('a missing email is null and unverified', () => {
		expect(map(base, { email_verified: true })).toMatchObject({
			email: null,
			emailVerified: false,
		});
	});

	test('a non-string email is ignored, never thrown on', () => {
		for (const email of [42, true, ['ada@acme.test'], { a: 1 }, null, '']) {
			expect(map(base, { email, email_verified: true })).toMatchObject({
				email: null,
				emailVerified: false,
			});
		}
	});

	test('a malformed address is null and unverified, even under claim trust', () => {
		for (const email of [
			'ada',
			'ada@',
			'@acme.test',
			'a@b@acme.test',
			'ada @acme.test',
			'ada@acme',
			'ada@acme.test..',
		]) {
			for (const emailTrust of ['claimAndDomain', 'domain', 'claim'] as const) {
				expect(
					map({ ...base, emailTrust }, { email, email_verified: true }),
				).toMatchObject({
					email: null,
					emailVerified: false,
				});
			}
		}
	});

	test('the domain is compared lowercase', () => {
		expect(
			map(base, { ...verified, email: 'User@Acme.TEST' }).emailVerified,
		).toBe(true);
	});

	test('a unicode and a punycode domain are the same', () => {
		const idn = { email_verified: true };
		expect(map(base, { ...idn, email: 'x@bücher.example' }).emailVerified).toBe(
			true,
		);
		expect(
			map(base, { ...idn, email: 'x@xn--bcher-kva.example' }).emailVerified,
		).toBe(true);
		expect(
			map(
				{ domains: ['xn--bcher-kva.example'] },
				{ ...idn, email: 'x@Bücher.example' },
			).emailVerified,
		).toBe(true);
	});

	test('a subdomain, or a parent, that is not listed does not match', () => {
		expect(
			map(base, { ...verified, email: 'ada@mail.acme.test' }).emailVerified,
		).toBe(false);
		expect(map(base, { ...verified, email: 'ada@test' }).emailVerified).toBe(
			false,
		);
		expect(
			map(base, { ...verified, email: 'ada@acme.test.evil.test' })
				.emailVerified,
		).toBe(false);
	});
});

describe('connectionIdentity: canonical address', () => {
	const policy: ClaimPolicy = {
		domains: ['hostile.test', 'xn--bcher-kva.test'],
	};
	const forms: readonly [string, string][] = [
		['ada@hostile.test.', 'ada@hostile.test'],
		['ada@HOSTILE.test', 'ada@hostile.test'],
		['ada@\uFF48ostile.test', 'ada@hostile.test'],
		['ada@hostile.test\u200B', 'ada@hostile.test'],
		['ada@hostile.test\u3002', 'ada@hostile.test'],
		['ada@hostile\uFF0Etest', 'ada@hostile.test'],
		['ada@bücher.test', 'ada@xn--bcher-kva.test'],
	];

	for (const [sent, wanted] of forms) {
		test(`returns the address the policy judged for ${JSON.stringify(sent)}`, () => {
			expect(map(policy, { email: sent, email_verified: true })).toMatchObject({
				email: wanted,
				emailVerified: true,
			});
		});
	}

	test('keeps the local part as sent', () => {
		expect(
			map(policy, { email: 'Ada.L@HOSTILE.test', email_verified: true }).email,
		).toBe('Ada.L@hostile.test');
	});

	test('a lookalike domain and a double address are unverified', () => {
		for (const email of [
			'ada@victim.test.hostile.test',
			'ada@victim.test@hostile.test',
		]) {
			expect(map(policy, { email, email_verified: true }).emailVerified).toBe(
				false,
			);
		}
	});
});
