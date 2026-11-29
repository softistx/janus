import { describe, expect, test } from 'bun:test';
import type { SocialProvider } from '@softistx/janus';
import { withFreshMfa } from './fresh-mfa';

const NOW = Date.UTC(2026, 10, 29);
const MAX_AGE = 600;

/** A provider whose identity carries this `authTime`. */
const answering = (authTime: Date | undefined): SocialProvider => ({
	authorizationUrl: async () => new URL('https://idp.example.test/'),
	exchange: async () => ({
		accountId: 'a',
		email: 'ada@example.test',
		emailVerified: true,
		acr: 'urn:clavix:acr:mfa',
		amr: ['mfa'],
		...(authTime === undefined ? {} : { authTime }),
	}),
});

const flow = {
	callback: new URLSearchParams(),
	state: 's',
	nonce: 'n',
	codeVerifier: 'v',
	stepUp: null,
};

const kept = async (authTime: Date | undefined) => {
	const identity = await withFreshMfa(
		answering(authTime),
		MAX_AGE,
		() => NOW,
	).exchange(flow);
	return identity.acr !== undefined && identity.amr !== undefined;
};
const at = (secondsFromNow: number) => new Date(NOW + secondsFromNow * 1000);

describe('withFreshMfa', () => {
	test('keeps acr and amr for a recent authentication', async () => {
		expect(await kept(at(-30))).toBe(true);
		expect(await kept(at(-MAX_AGE))).toBe(true);
	});

	test('tolerates a little clock skew into the future, not much', async () => {
		expect(await kept(at(30))).toBe(true);
		expect(await kept(at(60))).toBe(true);
		expect(await kept(at(61))).toBe(false);
		expect(await kept(at(120))).toBe(false);
	});

	test('drops them past maxAge, with no auth_time or with an invalid one', async () => {
		expect(await kept(at(-MAX_AGE - 1))).toBe(false);
		expect(await kept(undefined)).toBe(false);
		expect(await kept(new Date(Number.NaN))).toBe(false);
	});

	test('keeps the rest of the identity', async () => {
		const identity = await withFreshMfa(
			answering(undefined),
			MAX_AGE,
			() => NOW,
		).exchange(flow);
		expect(identity.email).toBe('ada@example.test');
	});
});
