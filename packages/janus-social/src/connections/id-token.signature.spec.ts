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
	NOW,
	type Rig,
	refusal,
	SECRET,
	sign,
} from './id-token.fixtures';

beforeEach(() => setSystemTime(new Date(NOW * 1000)));
afterEach(() => setSystemTime());

/** oauth4webapi's code for a signature that does not verify (and for an `alg` its own list refuses). */
const BAD_SIGNATURE = 'OAUTH_INVALID_RESPONSE';
const BAD_KEY = 'OAUTH_KEY_SELECTION_FAILED';
const WEAK_KEY = 'OAUTH_UNSUPPORTED_OPERATION';
const listing = (...algs: string[]) => ({
	id_token_signing_alg_values_supported: algs,
});

const rig = (over: Partial<Rig> = {}): Rig => ({ ...defaults(), ...over });
const rs256 = ALGORITHMS['RS256']?.[1] ?? { name: 'RSASSA-PKCS1-v1_5' };
const signed = (claims = baseClaims(), header: Record<string, unknown> = {}) =>
	sign('rsa', rs256, { alg: 'RS256', kid: 'k1', ...header }, claims);
const b64 = (value: unknown) =>
	Buffer.from(JSON.stringify(value)).toString('base64url');

async function hmac(
	secret: string | ArrayBuffer | Uint8Array,
	claims = baseClaims(),
) {
	const head = b64({ alg: 'HS256', kid: 'k1', typ: 'JWT' });
	const body = b64(claims);
	const key = await crypto.subtle.importKey(
		'raw',
		typeof secret === 'string'
			? new TextEncoder().encode(secret)
			: new Uint8Array(secret).slice(),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign'],
	);
	const mac = await crypto.subtle.sign(
		'HMAC',
		key,
		new TextEncoder().encode(`${head}.${body}`),
	);
	return `${head}.${body}.${Buffer.from(mac).toString('base64url')}`;
}

describe('ID token signature: accepted', () => {
	test('a valid RS256 token is accepted and its claims returned', async () => {
		expect((await exchange(rig())).claims?.sub).toBe('account-1');
	});

	test('the default list takes ES256 and EdDSA tokens too', async () => {
		for (const [alg, key] of [
			['ES256', 'es256'],
			['EdDSA', 'ed'],
		] as const) {
			const got = await exchange(
				rig({
					alg,
					signWith: key,
					published: [[key, 'k1', alg]],
					metadata: { id_token_signing_alg_values_supported: [alg] },
				}),
			);
			expect(got.claims?.sub).toBe('account-1');
		}
	});
});

describe('ID token signature: refused', () => {
	test('a tampered payload', async () => {
		const [head, , signature] = (await signed()).split('.');
		const forged = b64(baseClaims({ sub: 'admin' }));
		expect(
			await refusal(
				exchange(rig({ idToken: `${head}.${forged}.${signature}` })),
			),
		).toBe(BAD_SIGNATURE);
	});

	test('a tampered signature', async () => {
		const [head, body, signature] = (await signed()).split('.');
		const bytes = Buffer.from(signature ?? '', 'base64url');
		bytes[0] = (bytes[0] ?? 0) ^ 0xff;
		const idToken = `${head}.${body}.${bytes.toString('base64url')}`;
		expect(await refusal(exchange(rig({ idToken })))).toBe(BAD_SIGNATURE);
	});

	test('an unsigned token, alg none, with an empty or a copied signature', async () => {
		const head = b64({ alg: 'none', kid: 'k1' });
		const body = b64(baseClaims());
		for (const tail of ['', 'AAAA']) {
			const idToken = `${head}.${body}.${tail}`;
			// oauth4webapi's own `alg` check stops it first; `alg.spec.ts` holds ours
			expect(await refusal(exchange(rig({ idToken })))).toBe(BAD_SIGNATURE);
			expect(
				await refusal(exchange(rig({ idToken }), { algorithm: 'RS256' })),
			).toBe(BAD_SIGNATURE);
		}
	});

	test('HS256 signed with the client secret', async () => {
		const idToken = await hmac(SECRET);
		expect(await refusal(exchange(rig({ idToken })))).toBe(BAD_SIGNATURE);
		// a document that lists HS256 gets past oauth4webapi's alg check: ours refuses it
		const widened = rig({ idToken, metadata: listing('HS256', 'RS256') });
		expect(await refusal(exchange(widened))).toBe('alg');
	});

	test('key confusion: HS256 signed with the published public key as the secret', async () => {
		const { published } = rig();
		const jwk = await crypto.subtle.exportKey(
			'jwk',
			(await import('./id-token.fixtures')).KEYS.rsa.publicKey,
		);
		const secrets = [
			Buffer.from(jwk.n ?? '', 'base64url'),
			new TextEncoder().encode(JSON.stringify(jwk)),
		];
		for (const secret of secrets) {
			const idToken = await hmac(secret);
			expect(await refusal(exchange(rig({ idToken, published })))).toBe(
				BAD_SIGNATURE,
			);
			const widened = rig({
				idToken,
				published,
				metadata: listing('HS256', 'RS256'),
			});
			expect(await refusal(exchange(widened))).toBe('alg');
		}
	});

	test('an algorithm outside the pinned one, with a valid key', async () => {
		const pinned = rig({
			alg: 'ES256',
			signWith: 'es256',
			published: [['es256', 'k1', 'ES256']],
			metadata: listing('RS256', 'ES256'),
		});
		expect(await refusal(exchange(pinned, { algorithm: 'RS256' }))).toBe(
			BAD_SIGNATURE,
		);
		// and the other way round
		expect(await refusal(exchange(rig(), { algorithm: 'ES256' }))).toBe(
			BAD_SIGNATURE,
		);
		// without a pin, the document's list is oauth4webapi's and the default list is ours
		const open = rig({ ...pinned, metadata: listing('ES256') });
		expect((await exchange(open)).claims?.sub).toBe('account-1');
	});

	test('an algorithm outside the default list: RS512 here', async () => {
		const idToken = await sign(
			'rsa',
			{ name: 'RSASSA-PKCS1-v1_5' },
			{ alg: 'RS512', kid: 'k1' },
			baseClaims(),
		);
		expect(
			await refusal(exchange(rig({ idToken, metadata: listing('RS512') }))),
		).toBe('alg');
	});

	test('an RSA key under 2048 bits', async () => {
		const weak = rig({
			signWith: 'weak',
			published: [['weak', 'k1', 'RS256']],
		});
		expect(await refusal(exchange(weak))).toBe(WEAK_KEY);
	});

	test('a kid the key set does not hold', async () => {
		expect(await refusal(exchange(rig({ kid: 'ghost' })))).toBe(BAD_KEY);
	});

	test('a key set swapped after the token was issued', async () => {
		const swapped = rig({ published: [['es256', 'k1', 'RS256']] });
		expect(await refusal(exchange(swapped))).toBe(BAD_KEY);
		const other = rig({ published: [['rsa2', 'k1', 'RS256']] });
		expect(await refusal(exchange(other))).toBe(BAD_SIGNATURE);
	});

	test('an EdDSA token whose published key is not an Ed25519 key is refused', async () => {
		const wrong = rig({
			alg: 'EdDSA',
			signWith: 'ed',
			published: [['es256', 'k1', 'EdDSA']],
			metadata: listing('EdDSA'),
		});
		expect(await refusal(exchange(wrong))).toBe(BAD_KEY);
	});

	test('a token with a tampered header alg is refused whatever the key', async () => {
		const [, body, signature] = (await signed()).split('.');
		const head = b64({ alg: 'ES256', kid: 'k1' });
		const idToken = `${head}.${body}.${signature}`;
		expect(
			await refusal(
				exchange(rig({ idToken, metadata: listing('ES256', 'RS256') })),
			),
		).toBe(BAD_KEY);
	});
});

test('the connection pin outranks the discovery document, which cannot widen or narrow it', async () => {
	const got = rig({ metadata: listing('ES256') });
	expect((await exchange(got, { algorithm: 'RS256' })).claims?.sub).toBe(
		'account-1',
	);
});
