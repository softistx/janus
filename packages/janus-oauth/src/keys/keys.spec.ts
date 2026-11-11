import { describe, expect, it } from 'bun:test';
import { exportJWK, importJWK, jwtVerify, SignJWT } from 'jose';
import { publicJwks } from './jwks';
import { createMemorySigningKeys } from './memory';
import { rotateSigningKeys } from './rotate';
import { assertSigningKeyStore } from './store';

const T0 = Date.UTC(2026, 10, 10);
const at = (ms: number) => new Date(T0 + ms);
const DAY = 86_400_000;
const options = { lead: '1h', retireAfter: '2h', every: '1d' } as const;

describe('rotateSigningKeys', () => {
	it('inserts a current key into an empty store', async () => {
		const store = createMemorySigningKeys();
		const done = await rotateSigningKeys(store, { ...options, now: at(0) });
		const keys = await store.findKeys(at(0));
		expect(keys.map((k) => k.status)).toEqual(['current']);
		expect(done.inserted).toEqual([keys[0]?.kid as string]);
		expect(keys[0]?.alg).toBe('ES256');
	});

	it('runs the whole life: next ahead by lead, promote when due, retired until retireAfter', async () => {
		const store = createMemorySigningKeys();
		await rotateSigningKeys(store, { ...options, now: at(0) });
		const [first] = await store.findKeys(at(0));

		// Too early: nothing to do.
		expect(
			await rotateSigningKeys(store, { ...options, now: at(DAY / 2) }),
		).toEqual({ inserted: [], promoted: [] });

		// every - lead old: a next key is published ahead.
		const ahead = at(DAY - 3_600_000);
		const made = await rotateSigningKeys(store, { ...options, now: ahead });
		expect(made.inserted).toHaveLength(1);
		expect((await store.findKeys(ahead)).map((k) => k.status)).toEqual([
			'current',
			'next',
		]);
		expect(await rotateSigningKeys(store, { ...options, now: ahead })).toEqual({
			inserted: [],
			promoted: [],
		});

		// Due: promoted, the old one retired and still published.
		const due = at(DAY);
		const moved = await rotateSigningKeys(store, { ...options, now: due });
		expect(moved.promoted).toEqual([...made.inserted]);
		const after = await store.findKeys(due);
		expect(after.find((k) => k.kid === first?.kid)?.status).toBe('retired');
		expect(after.find((k) => k.kid === made.inserted[0])?.status).toBe(
			'current',
		);

		// After retireAfter the retired key leaves.
		const later = await store.findKeys(at(DAY + 2 * 3_600_000));
		expect(later.map((k) => k.kid)).toEqual([...made.inserted]);
	});

	it('generates EdDSA keys on request, and the keys sign and verify', async () => {
		const store = createMemorySigningKeys();
		await rotateSigningKeys(store, { ...options, now: at(0), alg: 'EdDSA' });
		const [key] = await store.findKeys(at(0));
		expect(key?.publicJwk.crv).toBe('Ed25519');
		const priv = await importJWK(key?.privateJwk as never, 'EdDSA');
		const jwt = await new SignJWT({ a: 1 })
			.setProtectedHeader({ alg: 'EdDSA', kid: key?.kid as string })
			.sign(priv);
		const pub = await importJWK(
			(await publicJwks(store, at(0))).keys[0] as never,
			'EdDSA',
		);
		expect((await jwtVerify(jwt, pub)).payload['a']).toBe(1);
		expect(await exportJWK(pub)).toMatchObject({ kty: 'OKP' });
	});

	it('refuses an every that is not longer than lead', async () => {
		await expect(
			rotateSigningKeys(createMemorySigningKeys(), {
				now: at(0),
				lead: '2d',
				retireAfter: '1h',
				every: '1d',
			}),
		).rejects.toThrow('every must be longer than lead');
	});
});

describe('rotateSigningKeys without a current key', () => {
	it('inserts a new current after the current one was retired', async () => {
		const store = createMemorySigningKeys();
		await rotateSigningKeys(store, { ...options, now: at(0) });
		const [first] = await store.findKeys(at(0));
		await store.retire(first?.kid as string, at(1_000), at(DAY));
		await rotateSigningKeys(store, { ...options, now: at(2_000) });
		const keys = await store.findKeys(at(3_000));
		expect(keys.filter((k) => k.status === 'current')).toHaveLength(1);
		expect(keys.find((k) => k.status === 'current')?.kid).not.toBe(first?.kid);
	});

	it('promotes the oldest next at once when the current key is gone', async () => {
		const store = createMemorySigningKeys();
		await rotateSigningKeys(store, { ...options, now: at(0) });
		await rotateSigningKeys(store, { ...options, now: at(DAY - 3_600_000) });
		const [first, second] = await store.findKeys(at(DAY - 3_600_000));
		await store.retire(first?.kid as string, at(DAY - 1_000), at(2 * DAY));
		const done = await rotateSigningKeys(store, {
			...options,
			now: at(DAY - 500),
		});
		expect(done.promoted).toEqual([second?.kid as string]);
		const keys = await store.findKeys(at(DAY));
		expect(keys.find((k) => k.status === 'current')?.kid).toBe(second?.kid);
	});

	it('survives two instances stepping at once', async () => {
		const store = createMemorySigningKeys();
		await Promise.all([
			rotateSigningKeys(store, { ...options, now: at(0) }),
			rotateSigningKeys(store, { ...options, now: at(0) }),
		]);
		expect((await store.findKeys(at(0))).map((k) => k.status)).toEqual([
			'current',
		]);
	});
});

describe('publicJwks', () => {
	it('drops a d that slipped into a record', async () => {
		const store = createMemorySigningKeys();
		await rotateSigningKeys(store, { ...options, now: at(0) });
		const [key] = await store.findKeys(at(0));
		const other = createMemorySigningKeys();
		await other.insertKey({
			...(key as NonNullable<typeof key>),
			status: 'current',
			retiredAt: null,
			publishUntil: null,
			publicJwk: { ...key?.publicJwk, d: 'secret' } as never,
		});
		const jwks = await publicJwks(other, at(0));
		expect('d' in (jwks.keys[0] as object)).toBe(false);
	});

	it('publishes current and unexpired retired keys, public members only', async () => {
		const store = createMemorySigningKeys();
		await rotateSigningKeys(store, { ...options, now: at(0) });
		await rotateSigningKeys(store, { ...options, now: at(DAY - 3_600_000) });
		await rotateSigningKeys(store, { ...options, now: at(DAY) });
		const jwks = await publicJwks(store, at(DAY + 1));
		expect(jwks.keys).toHaveLength(2);
		for (const key of jwks.keys) {
			expect('d' in key).toBe(false);
			expect(Object.keys(key).sort()).toEqual([
				'alg',
				'crv',
				'kid',
				'kty',
				'use',
				'x',
				'y',
			]);
		}
	});
});

describe('assertSigningKeyStore', () => {
	it('names the first missing method', () => {
		expect(() =>
			assertSigningKeyStore({
				findKeys() {},
				findCurrentKey() {},
				findPublicKeys() {},
				insertKey() {},
				retire() {},
			}),
		).toThrow('no promote() method');
		expect(() => assertSigningKeyStore(null)).toThrow('pass a SigningKeyStore');
		assertSigningKeyStore(createMemorySigningKeys());
	});
});
