import { describe, expect, it } from 'bun:test';
import { hashOAuthSecret } from '../secrets';
import { chainOpened } from './revoke.chain.fixtures';

const invalidGrant = { code: 'invalid_grant' };

describe('a chain revoked while a refresh writes', () => {
	it('a rotation whose successor the sweep missed hands nothing out', async () => {
		const env = await chainOpened();
		const other = await env.signIn();
		const first = await env.signIn();
		const { rotateRefreshToken } = env.store;
		let successor: string | undefined;
		env.store.rotateRefreshToken = async (hash, next, now) => {
			const rotation = await rotateRefreshToken.call(
				env.store,
				hash,
				next,
				now,
			);
			// The parent stamped after the write, the successor missed.
			await env.store.revokeRefreshToken(hash, now);
			successor = next.refreshToken.tokenHash;
			return rotation;
		};
		expect(await env.refusedRefresh(first.refresh_token)).toMatchObject(
			invalidGrant,
		);
		env.store.rotateRefreshToken = rotateRefreshToken;
		expect(
			(await env.store.findRefreshToken(successor as string))?.revokedAt,
		).not.toBeNull();
		expect(await env.standing()).toBe(true);
		await expect(env.refresh(other.refresh_token)).resolves.toBeDefined();
	});

	it('a tolerated use stored after the sweep hands nothing out', async () => {
		const env = await chainOpened({
			lifetimes: { refreshReuseGrace: '1m' },
		});
		const other = await env.signIn();
		const first = await env.signIn();
		const next = await env.refresh(first.refresh_token);
		const { insertRefreshToken } = env.store;
		let tolerated: string | undefined;
		env.store.insertRefreshToken = async (token) => {
			await env.revoke(next.refresh_token);
			tolerated = token.tokenHash;
			return insertRefreshToken.call(env.store, token);
		};
		expect(await env.refusedRefresh(first.refresh_token)).toMatchObject(
			invalidGrant,
		);
		env.store.insertRefreshToken = insertRefreshToken;
		expect(
			(await env.store.findRefreshToken(tolerated as string))?.revokedAt,
		).not.toBeNull();
		expect(await env.standing()).toBe(true);
		await expect(env.refresh(other.refresh_token)).resolves.toBeDefined();
	});

	it('an ancestor revoked as the leaf rotates: before the write', async () => {
		const env = await chainOpened();
		const other = await env.signIn();
		const first = await env.signIn();
		const leaf = await env.refresh(first.refresh_token);
		const { rotateRefreshToken } = env.store;
		env.store.rotateRefreshToken = async (hash, next, now) => {
			await env.revoke(first.refresh_token);
			return rotateRefreshToken.call(env.store, hash, next, now);
		};
		expect(await env.refusedRefresh(leaf.refresh_token)).toMatchObject(
			invalidGrant,
		);
		env.store.rotateRefreshToken = rotateRefreshToken;
		expect(await env.works(leaf.access_token)).toBe(false);
		await expect(env.refresh(other.refresh_token)).resolves.toBeDefined();
	});

	it('an ancestor revoked as the leaf rotates: the leaf rotates first', async () => {
		const env = await chainOpened();
		const other = await env.signIn();
		const first = await env.signIn();
		const leaf = await env.refresh(first.refresh_token);
		const { revokeRefreshToken } = env.store;
		let newest: Awaited<ReturnType<typeof env.refresh>> | undefined;
		env.store.revokeRefreshToken = async (hash, at) => {
			newest = await env.refresh(leaf.refresh_token);
			return revokeRefreshToken.call(env.store, hash, at);
		};
		await env.revoke(first.refresh_token);
		env.store.revokeRefreshToken = revokeRefreshToken;
		const last = newest as NonNullable<typeof newest>;
		expect(await env.works(last.access_token)).toBe(false);
		expect(await env.refusedRefresh(last.refresh_token)).toMatchObject(
			invalidGrant,
		);
		await expect(env.refresh(other.refresh_token)).resolves.toBeDefined();
	});
});

/**
 * Two sign-ins, A's first token spent within the grace, and `meanwhile` run
 * between the read of that token and the claim of its reuse.
 */
async function reusedAsItClaims(
	meanwhile: (
		env: Awaited<ReturnType<typeof chainOpened>>,
		a: { readonly spent: string; readonly leaf: string },
	) => Promise<unknown>,
) {
	const env = await chainOpened({ lifetimes: { refreshReuseGrace: '1m' } });
	const b = await env.signIn();
	const first = await env.signIn();
	const leaf = await env.refresh(first.refresh_token);
	const { claimRefreshReuse } = env.store;
	if (claimRefreshReuse === undefined) throw new Error('no claim');
	env.store.claimRefreshReuse = async (hash, limit) => {
		env.store.claimRefreshReuse = claimRefreshReuse;
		await meanwhile(env, {
			spent: first.refresh_token,
			leaf: leaf.refresh_token,
		});
		return claimRefreshReuse.call(env.store, hash, limit);
	};
	const refusal = await env.refusedRefresh(first.refresh_token);
	return { env, b, leaf, refusal };
}

describe('a tolerated reuse whose claim is refused', () => {
	it('leaves the other chains when its own was revoked meanwhile', async () => {
		const { env, b, leaf, refusal } = await reusedAsItClaims((env, a) =>
			env.revoke(a.leaf),
		);
		expect(refusal).toMatchObject(invalidGrant);
		expect(await env.works(leaf.access_token)).toBe(false);
		expect(await env.refusedRefresh(leaf.refresh_token)).toMatchObject(
			invalidGrant,
		);
		expect(await env.standing()).toBe(true);
		await expect(env.refresh(b.refresh_token)).resolves.toBeDefined();
	});

	it('sweeps its chain when the revocation has not yet', async () => {
		const { env, b, leaf, refusal } = await reusedAsItClaims((env, a) =>
			env.store.revokeRefreshToken(hashOAuthSecret(a.spent), env.clock.now()),
		);
		expect(refusal).toMatchObject(invalidGrant);
		expect(await env.works(leaf.access_token)).toBe(false);
		expect((await env.refreshRecord(leaf.refresh_token))?.revokedAt).not.toBe(
			null,
		);
		expect(await env.standing()).toBe(true);
		await expect(env.refresh(b.refresh_token)).resolves.toBeDefined();
	});

	it('still ends the grant once the uses are spent', async () => {
		const env = await chainOpened({ lifetimes: { refreshReuseGrace: '1m' } });
		const b = await env.signIn();
		const first = await env.signIn();
		await env.refresh(first.refresh_token);
		for (let use = 0; use < 20; use += 1) {
			await env.refresh(first.refresh_token);
		}
		expect(await env.refusedRefresh(first.refresh_token)).toMatchObject(
			invalidGrant,
		);
		expect(await env.standing()).toBe(false);
		expect(await env.works(b.access_token)).toBe(false);
	});

	it('still ends the grant with a store that cannot revoke one chain', async () => {
		const { env, b, refusal } = await reusedAsItClaims((env, a) => {
			Reflect.deleteProperty(env.store, 'revokeTokenChain');
			return env.store.revokeRefreshToken(
				hashOAuthSecret(a.spent),
				env.clock.now(),
			);
		});
		expect(refusal).toMatchObject(invalidGrant);
		expect(await env.standing()).toBe(false);
		expect(await env.works(b.access_token)).toBe(false);
	});
});
