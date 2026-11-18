import { describe, expect, test } from 'bun:test';
import type { SocialError } from '@softistx/janus';
import {
	algorithmsOf,
	checkAlgorithm,
	checkClaims,
	DEFAULT_ALGORITHMS,
	headerAlgorithm,
	requireStepUp,
	toleranceOf,
} from './id-token';
import { refusalOf } from './id-token.fixtures';

const b64 = (value: unknown) =>
	Buffer.from(JSON.stringify(value)).toString('base64url');
const tokenWith = (header: unknown) => `${b64(header)}.${b64({})}.sig`;
const check = (name: string, run: () => unknown) =>
	expect(refusalOf(run)).toBe(name);

describe('the algorithm check, before any key is fetched', () => {
	test('none, HS*, an unlisted algorithm and every spelling of them are refused', () => {
		for (const alg of [
			'none',
			'None',
			'NONE',
			'HS256',
			'HS384',
			'HS512',
			'RS512',
			'ES384',
			'RS256 ',
			'',
			'rs256',
		]) {
			check('alg', () =>
				checkAlgorithm(tokenWith({ alg }), DEFAULT_ALGORITHMS),
			);
		}
	});

	test('a header that is not usable is refused', () => {
		for (const token of [
			undefined,
			42,
			'',
			'not-a-jwt',
			'%%%.x.y',
			tokenWith(null),
			tokenWith([]),
			tokenWith({}),
			tokenWith({ alg: 256 }),
			tokenWith('RS256'),
		]) {
			check('alg', () => headerAlgorithm(token));
		}
	});

	test('a pinned algorithm is the only one accepted', () => {
		const pinned = algorithmsOf('ES384');
		expect(pinned).toEqual(['ES384']);
		expect(checkAlgorithm(tokenWith({ alg: 'ES384' }), pinned)).toBe('ES384');
		check('alg', () => checkAlgorithm(tokenWith({ alg: 'RS256' }), pinned));
	});

	test('a record that pins none or HS256 is a TypeError at wiring', () => {
		for (const alg of ['none', 'HS256', 'ES256K']) {
			expect(() => algorithmsOf(alg as never)).toThrow(TypeError);
		}
		expect(algorithmsOf(undefined)).toEqual([
			'RS256',
			'PS256',
			'ES256',
			'EdDSA',
		]);
	});
});

describe('claims oauth4webapi would not see', () => {
	const policy = { issuer: 'https://idp.acme.test', clientId: 'client-1' };
	const claims = (over: Record<string, unknown>) => ({
		iss: policy.issuer,
		sub: 's',
		aud: 'client-1',
		iat: 1_000,
		exp: 2_000,
		...over,
	});

	test('an issuer that differs by one byte', () => {
		for (const iss of [
			`${policy.issuer}/`,
			policy.issuer.toUpperCase(),
			'https://idp.acme.test ',
			undefined,
		]) {
			check('iss', () =>
				checkClaims(claims({ iss }) as never, policy, 30, 1_000),
			);
		}
		expect(() =>
			checkClaims(claims({}) as never, policy, 30, 1_000),
		).not.toThrow();
	});

	test('an array audience of several members with no azp', () => {
		check('azp', () =>
			checkClaims(
				claims({ aud: ['client-1', 'x'] }) as never,
				policy,
				30,
				1_000,
			),
		);
	});

	test('iat: exactly the tolerance ahead passes, one second more does not', () => {
		expect(() =>
			checkClaims(claims({ iat: 1_030 }) as never, policy, 30, 1_000),
		).not.toThrow();
		check('iat', () =>
			checkClaims(claims({ iat: 1_031 }) as never, policy, 30, 1_000),
		);
		for (const iat of [Number.NaN, Number.POSITIVE_INFINITY, '1000', null]) {
			check('iat', () =>
				checkClaims(claims({ iat }) as never, policy, 30, 1_000),
			);
		}
	});
});

describe('tolerance and step-up', () => {
	test('toleranceOf defaults to 30 and takes whole seconds from 0 to 300', () => {
		expect(toleranceOf(undefined)).toBe(30);
		expect(toleranceOf(0)).toBe(0);
		expect(toleranceOf(300)).toBe(300);
		for (const bad of [301, -1, 0.5, Number.NaN, Number.NEGATIVE_INFINITY]) {
			expect(() => toleranceOf(bad)).toThrow(TypeError);
		}
	});

	test('a fixed step-up is held by the token, as the presets hold it', () => {
		const now = 1_800_000_000_000;
		const held = { acr: 'urn:mfa', auth_time: now / 1000 - 10 } as never;
		expect(() =>
			requireStepUp(held, { acrValues: ['urn:mfa'], maxAge: 60 }, now),
		).not.toThrow();
		expect(() => requireStepUp({} as never, undefined, now)).not.toThrow();
		for (const claims of [
			{},
			{ acr: 'urn:pwd', auth_time: now / 1000 },
			{ acr: 'urn:mfa' },
		]) {
			try {
				requireStepUp(
					claims as never,
					{ acrValues: ['urn:mfa'], maxAge: 60 },
					now,
				);
				throw new Error('expected a refusal');
			} catch (error) {
				expect((error as SocialError).code).toBe('SOCIAL_STEP_UP_UNMET');
			}
		}
	});
});
