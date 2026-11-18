import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from 'bun:test';
import {
	ALGORITHMS,
	baseClaims,
	defaults,
	exchange,
	KEYS,
	NOW,
	publicJwk,
	type Rig,
	refusal,
	sign,
} from './id-token.fixtures';

beforeEach(() => setSystemTime(new Date(NOW * 1000)));
afterEach(() => setSystemTime());

const BAD_SIGNATURE = 'OAUTH_INVALID_RESPONSE';
const BAD_KEY = 'OAUTH_KEY_SELECTION_FAILED';
const rs256 = ALGORITHMS['RS256']?.[1] ?? { name: 'RSASSA-PKCS1-v1_5' };
const rig = (over: Partial<Rig> = {}): Rig => ({ ...defaults(), ...over });
const b64 = (value: unknown) =>
	Buffer.from(JSON.stringify(value)).toString('base64url');
/** An RS256 token signed by `key`; `header` is merged over `alg` and `kid`. */
const token = (
	header: Record<string, unknown> = {},
	key: 'rsa' | 'rsa2' = 'rsa',
) => sign(key, rs256, { alg: 'RS256', kid: 'k1', ...header }, baseClaims());
const rsaJwk = (kid = 'k1', alg = 'RS256') => publicJwk('rsa', kid, alg);

describe('ID token header: key selection', () => {
	test('a token with no kid is refused when the set holds two keys', async () => {
		const jwks = [await rsaJwk('a'), await publicJwk('rsa2', 'b', 'RS256')];
		const idToken = await token({ kid: undefined });
		expect(await refusal(exchange(rig({ idToken, jwks })))).toBe(BAD_KEY);
	});

	test('a token with no kid is accepted when the set holds one key', async () => {
		const idToken = await token({ kid: undefined });
		const got = await exchange(rig({ idToken, jwks: [await rsaJwk('a')] }));
		expect(got.claims?.sub).toBe('account-1');
	});

	test('an RS256 token is refused against an EC key published under its kid', async () => {
		const { alg: _alg, ...ec } = await publicJwk('es256', 'k1', 'ES256');
		expect(await refusal(exchange(rig({ jwks: [ec] })))).toBe(BAD_KEY);
	});

	test('a key whose own alg differs from the header is refused', async () => {
		const jwks = [await rsaJwk('k1', 'RS384')];
		expect(await refusal(exchange(rig({ jwks })))).toBe(BAD_KEY);
	});

	test('a key meant for encryption (use: enc) is refused', async () => {
		const jwks = [{ ...(await rsaJwk()), use: 'enc' }];
		expect(await refusal(exchange(rig({ jwks })))).toBe(BAD_KEY);
	});

	test('a key that may only sign (key_ops) is refused for verification', async () => {
		const jwks = [{ ...(await rsaJwk()), key_ops: ['sign'] }];
		expect(await refusal(exchange(rig({ jwks })))).toBe(BAD_KEY);
	});
});

describe('ID token header: parameters that name a key or change the format', () => {
	test('jku, x5u and an embedded jwk are ignored: the issuer key set decides', async () => {
		const attacker = await crypto.subtle.exportKey('jwk', KEYS.rsa2.publicKey);
		const idToken = await token(
			{
				jku: 'https://evil.test/jwks',
				x5u: 'https://evil.test/x5',
				jwk: attacker,
			},
			'rsa2',
		);
		expect(await refusal(exchange(rig({ idToken })))).toBe(BAD_SIGNATURE);
	});

	test('a crit header is refused', async () => {
		const idToken = await token({ crit: ['exp'] });
		expect(await refusal(exchange(rig({ idToken })))).toBeTruthy();
	});

	test('b64: false with crit is refused', async () => {
		const idToken = await token({ b64: false, crit: ['b64'] });
		expect(await refusal(exchange(rig({ idToken })))).toBeTruthy();
	});

	test('b64: false without crit is an ordinary JWS and accepted', async () => {
		const got = await exchange(rig({ idToken: await token({ b64: false }) }));
		expect(got.claims?.sub).toBe('account-1');
	});

	test('a five-part JWE is refused', async () => {
		const idToken = [
			b64({ alg: 'RSA-OAEP', enc: 'A256GCM', cty: 'JWT' }),
			'a',
			'b',
			'c',
			'd',
		].join('.');
		expect(await refusal(exchange(rig({ idToken })))).toBeTruthy();
	});
});
