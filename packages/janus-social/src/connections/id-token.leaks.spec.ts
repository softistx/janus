import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from 'bun:test';
import { SocialError } from '@softistx/janus';
import {
	ACCESS,
	baseClaims,
	defaults,
	exchange,
	NOW,
	SECRET,
	sign,
} from './id-token.fixtures';

beforeEach(() => setSystemTime(new Date(NOW * 1000)));
afterEach(() => setSystemTime());

const LEAKY = {
	sub: 'SECRET-sub-value',
	email: 'secret.person@leak.test',
	name: 'SECRET Person',
	nonce: 'SECRET-nonce',
	azp: 'SECRET-azp',
	acr: 'SECRET-acr',
};

/** Everything an error shows: message, own fields, and the whole cause chain. */
function shown(error: unknown): string {
	const seen: string[] = [];
	for (
		let e: unknown = error;
		e instanceof Object && seen.length < 5;
		e = (e as { cause?: unknown }).cause
	) {
		seen.push(String((e as Error).message), JSON.stringify({ ...e }));
	}
	return seen.join('\n');
}

describe('a refusal never shows a token, a claim, a key or a secret', () => {
	const cases: Array<[string, () => Promise<unknown>]> = [
		['a wrong azp', () => exchange({ ...defaults(), claims: LEAKY })],
		[
			'a wrong nonce',
			() => exchange({ ...defaults(), claims: { ...LEAKY, azp: undefined } }),
		],
		[
			'a future iat',
			() =>
				exchange({
					...defaults(),
					claims: {
						...LEAKY,
						azp: undefined,
						nonce: undefined,
						iat: NOW + 999,
					},
				}),
		],
		[
			'a bad at_hash',
			() =>
				exchange({
					...defaults(),
					claims: { sub: LEAKY.sub, at_hash: 'SECRET-hash' },
				}),
		],
		[
			'an unmet step-up',
			() =>
				exchange(
					{ ...defaults(), claims: { acr: LEAKY.acr } },
					{ stepUp: { acrValues: ['urn:mfa'] } },
				),
		],
		[
			'a long subject',
			() =>
				exchange({
					...defaults(),
					claims: { sub: `SECRET${'x'.repeat(300)}` },
				}),
		],
		[
			'a tampered token',
			async () => {
				const [head, , signature] = (
					await sign(
						'rsa',
						{ name: 'RSASSA-PKCS1-v1_5' },
						{ alg: 'RS256', kid: 'k1' },
						baseClaims(),
					)
				).split('.');
				const body = Buffer.from(JSON.stringify(baseClaims(LEAKY))).toString(
					'base64url',
				);
				return exchange({
					...defaults(),
					idToken: `${head}.${body}.${signature}`,
				});
			},
		],
		[
			'an unlisted algorithm',
			() =>
				exchange({
					...defaults(),
					claims: LEAKY,
					metadata: {
						id_token_signing_alg_values_supported: ['RS512', 'RS256'],
					},
					alg: 'RS512',
				}),
		],
	];

	for (const [name, run] of cases) {
		test(name, async () => {
			const error = await run().then(
				() => undefined,
				(failure: unknown) => failure,
			);
			expect(error).toBeInstanceOf(SocialError);
			const text = shown(error);
			for (const secret of [
				'SECRET',
				ACCESS,
				SECRET,
				'account-1',
				'client-1',
				'idp.acme.test',
				'eyJ',
			]) {
				expect(text).not.toContain(secret);
			}
		});
	}
});
