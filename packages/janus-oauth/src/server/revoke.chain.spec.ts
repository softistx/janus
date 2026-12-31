import { describe, expect, it } from 'bun:test';
import {
	confidentialId,
	confidentialSecret,
	refused,
	tokenRequest,
} from '../../test/flow';
import { chainOpened } from './revoke.chain.fixtures';

const invalidGrant = { code: 'invalid_grant' };

describe('revoke a refresh token: its chain only', () => {
	it('two sign-ins, the first revoked: the second goes on', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		const second = await env.signIn();
		await env.revoke(first.refresh_token);
		expect(await env.refusedRefresh(first.refresh_token)).toMatchObject(
			invalidGrant,
		);
		expect(await env.works(first.access_token)).toBe(false);
		expect(await env.standing()).toBe(true);
		expect(await env.works(second.access_token)).toBe(true);
		const next = await env.refresh(second.refresh_token);
		expect(await env.works(next.access_token)).toBe(true);
	});

	it('two sign-ins, the second revoked: the first goes on', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		const second = await env.signIn();
		await env.revoke(second.refresh_token);
		expect(await env.refusedRefresh(second.refresh_token)).toMatchObject(
			invalidGrant,
		);
		expect(await env.works(second.access_token)).toBe(false);
		expect(await env.works(first.access_token)).toBe(true);
		await expect(env.refresh(first.refresh_token)).resolves.toBeDefined();
	});

	it('the last chain revoked closes the grant, and says so', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		const second = await env.signIn();
		await env.revoke(first.refresh_token);
		expect(env.types()).not.toContain('oauth.grant.revoked');
		expect(
			env.seen.find((event) => event.type === 'oauth.chain.revoked'),
		).toMatchObject({
			clientId: 'client-1',
			userId: env.user.id,
			data: { accessTokens: 1, refreshTokens: 0 },
		});
		await env.revoke(second.refresh_token);
		expect(await env.standing()).toBe(false);
		expect(
			env.types().filter((type) => type === 'oauth.grant.revoked'),
		).toHaveLength(1);
		expect(
			env.types().filter((type) => type === 'oauth.chain.revoked'),
		).toHaveLength(1);
	});

	it('every token of the chain goes: spent ancestors, successors and a tolerated pair', async () => {
		const env = await chainOpened({
			lifetimes: { refreshReuseGrace: '1m' },
		});
		const other = await env.signIn();
		const first = await env.signIn();
		const next = await env.refresh(first.refresh_token);
		const tolerated = await env.refresh(first.refresh_token);
		await env.revoke(first.refresh_token);
		for (const answer of [first, next, tolerated]) {
			expect(await env.works(answer.access_token)).toBe(false);
			expect(
				(await env.refreshRecord(answer.refresh_token))?.revokedAt,
			).not.toBeNull();
			expect(await env.refusedRefresh(answer.refresh_token)).toMatchObject(
				invalidGrant,
			);
		}
		expect(await env.standing()).toBe(true);
		expect(await env.works(other.access_token)).toBe(true);
		await expect(env.refresh(other.refresh_token)).resolves.toBeDefined();
	});

	it('a spent token of a revoked chain shown again is refused, and the other chain stands', async () => {
		const env = await chainOpened();
		const other = await env.signIn();
		const first = await env.signIn();
		const next = await env.refresh(first.refresh_token);
		await env.revoke(next.refresh_token);
		expect(await env.refusedRefresh(first.refresh_token)).toMatchObject(
			invalidGrant,
		);
		expect(env.types()).not.toContain('oauth.refresh.reused');
		expect(await env.standing()).toBe(true);
		await expect(env.refresh(other.refresh_token)).resolves.toBeDefined();
	});

	it('a spent token revokes its own chain, leaf included', async () => {
		const env = await chainOpened();
		const other = await env.signIn();
		const first = await env.signIn();
		const next = await env.refresh(first.refresh_token);
		await env.revoke(first.refresh_token);
		expect(await env.works(next.access_token)).toBe(false);
		expect(await env.refusedRefresh(next.refresh_token)).toMatchObject(
			invalidGrant,
		);
		await expect(env.refresh(other.refresh_token)).resolves.toBeDefined();
	});

	it('a reuse in one chain still revokes the whole grant', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		const second = await env.signIn();
		await env.refresh(first.refresh_token);
		expect(await env.refusedRefresh(first.refresh_token)).toMatchObject(
			invalidGrant,
		);
		expect(await env.standing()).toBe(false);
		expect(await env.works(second.access_token)).toBe(false);
		expect(await env.refusedRefresh(second.refresh_token)).toMatchObject(
			invalidGrant,
		);
	});

	it('a replayed code still revokes the whole grant', async () => {
		const env = await chainOpened();
		const code = await env.approve();
		await env.exchangeCode(code);
		const second = await env.signIn();
		expect(
			await refused(env.oauth.exchangeCode(tokenRequest(code))),
		).toMatchObject(invalidGrant);
		expect(await env.standing()).toBe(false);
		expect(await env.works(second.access_token)).toBe(false);
	});

	it('a consent approved and not yet exchanged survives the revoke of an old token', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		const code = await env.approve();
		await env.revoke(first.refresh_token);
		expect(await env.works(first.access_token)).toBe(false);
		const second = await env.exchangeCode(code);
		expect(await env.works(second.access_token)).toBe(true);
	});

	it('a consent landing while the grant is being closed keeps it', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		const restoreGrant = env.store.restoreGrant as NonNullable<
			typeof env.store.restoreGrant
		>;
		let code: string | undefined;
		env.store.restoreGrant = async (match, next, at) => {
			if (next === null && code === undefined) code = await env.approve();
			return restoreGrant.call(env.store, match, next, at);
		};
		await env.revoke(first.refresh_token);
		expect(code).toBeDefined();
		expect(await env.standing()).toBe(true);
		expect(await env.works(first.access_token)).toBe(false);
		const second = await env.exchangeCode(code as string);
		expect(await env.works(second.access_token)).toBe(true);
	});

	it('another client, or a wrong secret, revokes nothing', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		await env.oauth.revoke(
			{ token: first.refresh_token },
			{ clientId: confidentialId, clientSecret: confidentialSecret },
		);
		expect(
			await refused(
				env.oauth.revoke(
					{ token: first.refresh_token },
					{ clientId: confidentialId, clientSecret: 'wrong' },
				),
			),
		).toMatchObject({ code: 'invalid_client' });
		expect(await env.works(first.access_token)).toBe(true);
		await expect(env.refresh(first.refresh_token)).resolves.toBeDefined();
	});

	it('an access token still revokes itself only', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		await env.revoke(first.access_token);
		expect(await env.works(first.access_token)).toBe(false);
		await expect(env.refresh(first.refresh_token)).resolves.toBeDefined();
	});

	it('after an outage, a retry ends the chain', async () => {
		const env = await chainOpened();
		const other = await env.signIn();
		const first = await env.signIn();
		const revokeTokenChain = env.store.revokeTokenChain as NonNullable<
			typeof env.store.revokeTokenChain
		>;
		env.store.revokeTokenChain = async () => {
			throw new Error('down');
		};
		await refused(env.revoke(first.refresh_token));
		env.store.revokeTokenChain = revokeTokenChain;
		await env.revoke(first.refresh_token);
		expect(await env.works(first.access_token)).toBe(false);
		expect(await env.works(other.access_token)).toBe(true);
	});
});
