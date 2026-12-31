import { describe, expect, it } from 'bun:test';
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
