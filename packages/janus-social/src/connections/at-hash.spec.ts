import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from 'bun:test';
import { atHashAlgorithm, atHashMatches, atHashOf } from './at-hash';
import {
	defaults,
	exchange,
	NOW,
	type Rig,
	refusal,
} from './id-token.fixtures';

/** OpenID Connect Core A.3's access token, and its `at_hash` for RS256. */
const SPEC_TOKEN = 'jHkWEdUXMU1BwAsC4vtUsZwnNvTIxEl0z9K3vx5KF0Y';
/** The same token's hash for the other sizes, computed with Python's hashlib. */
const VECTORS = {
	RS256: '77QmUPtjPfzWtF2AnpK9RQ',
	PS256: '77QmUPtjPfzWtF2AnpK9RQ',
	ES256: '77QmUPtjPfzWtF2AnpK9RQ',
	ES384: 'jtAeDp945y1dDqU3nkIVGNZP1HjH_MFs',
	RS384: 'jtAeDp945y1dDqU3nkIVGNZP1HjH_MFs',
	ES512: 'q7nS86GgvvFaZkzALLWqJYaJIKw2wCDAVfCAsm5CrBM',
	PS512: 'q7nS86GgvvFaZkzALLWqJYaJIKw2wCDAVfCAsm5CrBM',
	EdDSA: 'q7nS86GgvvFaZkzALLWqJYaJIKw2wCDAVfCAsm5CrBM',
} as const;

describe('at_hash', () => {
	test('the hash follows the algorithm, EdDSA being SHA-512', async () => {
		for (const [alg, expected] of Object.entries(VECTORS)) {
			expect(await atHashOf(alg, SPEC_TOKEN)).toBe(expected);
		}
		expect(atHashAlgorithm('EdDSA')).toBe('SHA-512');
		expect(atHashAlgorithm('Ed448')).toBeUndefined();
	});

	test('no hash for an algorithm that is not asymmetric and sized, nor for a non-ASCII token', async () => {
		for (const alg of [
			'none',
			'HS256',
			'RS1',
			'rs256',
			'ES257',
			'ML-DSA-44',
			'',
		]) {
			expect(await atHashOf(alg, SPEC_TOKEN)).toBeUndefined();
			expect(await atHashMatches(alg, VECTORS.RS256, SPEC_TOKEN)).toBe(false);
		}
		expect(await atHashOf('RS256', 'tökén')).toBeUndefined();
		expect(await atHashOf('RS256', '')).toBeUndefined();
	});

	test('matches only the exact hash', async () => {
		const ok = (claim: unknown) => atHashMatches('RS256', claim, SPEC_TOKEN);
		expect(await ok(VECTORS.RS256)).toBe(true);
		for (const claim of [
			`${VECTORS.RS256}=`,
			VECTORS.RS256.slice(0, -1),
			`${VECTORS.RS256}A`,
			VECTORS.RS256.toLowerCase(),
			VECTORS.ES384,
			'',
			42,
			null,
			[VECTORS.RS256],
		]) {
			expect(await ok(claim)).toBe(false);
		}
	});
});

beforeEach(() => setSystemTime(new Date(NOW * 1000)));
afterEach(() => setSystemTime());

const suites = [
	['RS256', 'rsa', undefined],
	['ES384', 'es384', 'ES384'],
	['EdDSA', 'ed', undefined],
] as const;

describe('at_hash in an exchange', () => {
	const rigOf = (
		alg: string,
		key: 'rsa' | 'es384' | 'ed',
		claims: Record<string, unknown>,
	): Rig => ({
		...defaults(),
		alg,
		signWith: key,
		published: [[key, 'k1', alg]],
		metadata: { id_token_signing_alg_values_supported: [alg] },
		accessToken: SPEC_TOKEN,
		claims,
	});

	for (const [alg, key, pin] of suites) {
		const policy = pin === undefined ? {} : { algorithm: pin };
		const expected = VECTORS[alg];

		test(`${alg}: a matching at_hash is accepted`, async () => {
			const got = await exchange(
				rigOf(alg, key, { at_hash: expected }),
				policy,
			);
			expect(got.tokens.access_token).toBe(SPEC_TOKEN);
		});

		test(`${alg}: a different access token's hash is refused`, async () => {
			const other = await atHashOf(alg, 'another-access-token');
			expect(
				await refusal(exchange(rigOf(alg, key, { at_hash: other }), policy)),
			).toBe('at_hash');
		});

		test(`${alg}: a hash of the wrong size is refused`, async () => {
			const wrong = alg === 'ES384' ? VECTORS.RS256 : VECTORS.ES384;
			expect(
				await refusal(exchange(rigOf(alg, key, { at_hash: wrong }), policy)),
			).toBe('at_hash');
		});

		test(`${alg}: an absent at_hash is accepted, since the code flow makes it optional`, async () => {
			expect((await exchange(rigOf(alg, key, {}), policy)).claims?.sub).toBe(
				'account-1',
			);
		});
	}

	test('an at_hash that is not a string is refused, whatever the token', async () => {
		for (const atHash of [42, null, ['x'], { a: 1 }]) {
			expect(
				await refusal(exchange(rigOf('RS256', 'rsa', { at_hash: atHash }), {})),
			).toBe('at_hash');
		}
	});
});
