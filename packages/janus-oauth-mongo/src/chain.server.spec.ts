import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
	hashOAuthSecret,
	type OAuthAccessTokenRecord,
	type OAuthRefreshTokenRecord,
} from '@softistx/janus-oauth';
import { startMongo, type TestServer } from '../test/server';
import { setup } from '../test/undo-server';

/**
 * Revoking one chain while it rotates, over MongoDB. Left to chance the two
 * almost never meet where it matters, so the revocation is run from inside the
 * store the server holds, at the point each spec names.
 */
let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

/** Signs in to the same client again and again, all under one grant. */
async function signingIn(
	name: string,
	lifetimes: Parameters<typeof setup>[2] = {},
) {
	const env = await setup(server, name, lifetimes);
	const client = await env.store.findClient('client-1');
	if (client === null) throw new Error('the spec client is missing');
	await env.store.upsertClient({
		...client,
		grantTypes: ['authorization_code', 'refresh_token'],
	});
	const signIn = async () => {
		env.tick();
		const { code, grantId } = await env.consent('read');
		const tokens = await env.exchange(code);
		const refreshToken = tokens.refresh_token;
		if (refreshToken === undefined) throw new Error('expected a refresh_token');
		return { grantId, refreshToken, accessToken: tokens.access_token };
	};
	const revoke = (token: string) =>
		env.oauth.revoke({
			token,
			// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
			client_id: 'client-1',
		});
	return { ...env, signIn, revoke };
}

/** Whether every one of these records is still there, and revoked. */
async function allRevoked(
	env: Awaited<ReturnType<typeof signingIn>>,
	written: {
		readonly accessToken?: OAuthAccessTokenRecord;
		readonly refreshToken?: OAuthRefreshTokenRecord;
	},
): Promise<boolean> {
	const { accessToken, refreshToken } = written;
	if (accessToken === undefined || refreshToken === undefined) return false;
	const access = await env.store.findAccessToken(accessToken.tokenHash);
	const refresh = await env.store.findRefreshToken(refreshToken.tokenHash);
	return (
		access !== null &&
		access.revokedAt !== null &&
		refresh !== null &&
		refresh.revokedAt !== null
	);
}

/**
 * Two sign-ins, A's first token spent within the grace, and `meanwhile` run
 * between the read of that token and the claim of its reuse.
 */
async function reusedAsItClaims(
	name: string,
	meanwhile: (
		env: Awaited<ReturnType<typeof signingIn>>,
		a: { readonly spent: string; readonly leaf: string },
	) => Promise<unknown>,
) {
	const env = await signingIn(name, { refreshReuseGrace: '30s' });
	const other = await env.signIn();
	const chain = await env.signIn();
	const next = await env.refresh(chain.refreshToken);
	const { claimRefreshReuse } = env.store;
	if (claimRefreshReuse === undefined) throw new Error('no claim');
	env.store.claimRefreshReuse = async (hash, limit) => {
		env.store.claimRefreshReuse = claimRefreshReuse;
		await meanwhile(env, {
			spent: chain.refreshToken,
			leaf: next.refresh_token ?? '',
		});
		return claimRefreshReuse.call(env.store, hash, limit);
	};
	await expect(env.refresh(chain.refreshToken)).rejects.toMatchObject({
		code: 'invalid_grant',
	});
	return { env, other, next };
}

describe('revoking a chain while it rotates', () => {
	for (const presented of ['the token rotating', 'its ancestor'] as const) {
		it(`refuses a rotation revoked before its recheck, presented ${presented}`, async () => {
			const env = await signingIn(
				presented === 'its ancestor' ? 'chainAncestor' : 'chainLeaf',
			);
			const other = await env.signIn();
			const chain = await env.signIn();
			const next = await env.refresh(chain.refreshToken);
			const leaf = next.refresh_token ?? '';

			const written: Parameters<typeof allRevoked>[1][] = [];
			const { rotateRefreshToken } = env.store;
			env.store.rotateRefreshToken = async (hash, pair, now) => {
				env.store.rotateRefreshToken = rotateRefreshToken;
				const rotation = await rotateRefreshToken.call(
					env.store,
					hash,
					pair,
					now,
				);
				expect(rotation.status).toBe('rotated');
				await env.revoke(
					presented === 'its ancestor' ? chain.refreshToken : leaf,
				);
				written.push(pair);
				return rotation;
			};

			await expect(env.refresh(leaf)).rejects.toMatchObject({
				code: 'invalid_grant',
			});

			expect(written).toHaveLength(1);
			expect(await allRevoked(env, written[0] ?? {})).toBe(true);
			expect(await env.active(chain.accessToken)).toBe(false);
			expect(await env.active(next.access_token)).toBe(false);
			expect(await env.active(other.accessToken)).toBe(true);
			expect((await env.store.findGrant(other.grantId))?.revokedAt).toBeNull();
		}, 120_000);
	}

	it('closes a tolerated reuse revoked before its pair was written', async () => {
		const env = await signingIn('chainTolerated', {
			refreshReuseGrace: '30s',
		});
		const other = await env.signIn();
		const chain = await env.signIn();
		const next = await env.refresh(chain.refreshToken);

		const written: {
			accessToken?: OAuthAccessTokenRecord;
			refreshToken?: OAuthRefreshTokenRecord;
		} = {};
		const { claimRefreshReuse, insertAccessToken, insertRefreshToken } =
			env.store;
		if (claimRefreshReuse === undefined) throw new Error('no claim');
		// The revocation sweeps here; the pair it cannot see is written after.
		env.store.claimRefreshReuse = async (hash, limit) => {
			env.store.claimRefreshReuse = claimRefreshReuse;
			const claimed = await claimRefreshReuse.call(env.store, hash, limit);
			await env.revoke(next.refresh_token ?? '');
			env.store.insertAccessToken = async (token) => {
				written.accessToken = token;
				await insertAccessToken.call(env.store, token);
			};
			env.store.insertRefreshToken = async (token) => {
				written.refreshToken = token;
				await insertRefreshToken.call(env.store, token);
			};
			return claimed;
		};

		await expect(env.refresh(chain.refreshToken)).rejects.toMatchObject({
			code: 'invalid_grant',
		});

		expect(await allRevoked(env, written)).toBe(true);
		expect(await env.active(next.access_token)).toBe(false);
		expect(await env.active(other.accessToken)).toBe(true);
		expect((await env.store.findGrant(other.grantId))?.revokedAt).toBeNull();
	}, 120_000);

	it('leaves the other chains when a claim loses to a revoke of its own', async () => {
		const { env, other, next } = await reusedAsItClaims(
			'chainClaimRevoked',
			(env, a) => env.revoke(a.leaf),
		);

		expect(await env.active(next.access_token)).toBe(false);
		expect(await env.active(other.accessToken)).toBe(true);
		expect((await env.store.findGrant(other.grantId))?.revokedAt).toBeNull();
		await expect(env.refresh(other.refreshToken)).resolves.toBeDefined();
	}, 120_000);

	it('sweeps its chain when a claim loses to a revoke not swept yet', async () => {
		const { env, other, next } = await reusedAsItClaims(
			'chainClaimMarked',
			(env, a) =>
				env.store.revokeRefreshToken(hashOAuthSecret(a.spent), new Date(0)),
		);

		expect(await env.active(next.access_token)).toBe(false);
		expect(await env.active(other.accessToken)).toBe(true);
		expect((await env.store.findGrant(other.grantId))?.revokedAt).toBeNull();
		await expect(env.refresh(other.refreshToken)).resolves.toBeDefined();
	}, 120_000);
});
