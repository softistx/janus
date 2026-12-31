import { describe, expect, it } from 'bun:test';
import { asOlderRecords, chainOpened } from './revoke.chain.fixtures';

describe('revoke a refresh token: records older than chains', () => {
	it('a sign-in has a chain, its successors keep it, two sign-ins differ', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		const second = await env.signIn();
		const next = await env.refresh(first.refresh_token);
		const opened = await env.refreshRecord(first.refresh_token);
		const chain = opened?.chainId as string;
		expect(chain).toBeString();
		expect((await env.accessRecord(first.access_token))?.chainId).toBe(chain);
		expect((await env.refreshRecord(next.refresh_token))?.chainId).toBe(chain);
		expect((await env.accessRecord(next.access_token))?.chainId).toBe(chain);
		expect((await env.refreshRecord(second.refresh_token))?.chainId).not.toBe(
			chain,
		);
	});

	it('revoking a token older than chains revokes the whole grant', async () => {
		const env = await chainOpened();
		const older = await asOlderRecords(env.store, () => env.signIn());
		const successor = await env.refresh(older.refresh_token);
		expect(await env.refreshRecord(successor.refresh_token)).not.toHaveProperty(
			'chainId',
		);
		const newer = await env.signIn();
		await env.revoke(successor.refresh_token);
		expect(await env.standing()).toBe(false);
		expect(await env.works(successor.access_token)).toBe(false);
		expect(await env.works(newer.access_token)).toBe(false);
		expect(env.types()).toContain('oauth.grant.revoked');
		expect(env.types()).not.toContain('oauth.chain.revoked');
	});

	it('revoking a later sign-in spares the tokens older than chains', async () => {
		const env = await chainOpened();
		const older = await asOlderRecords(env.store, () => env.signIn());
		const newer = await env.signIn();
		await env.revoke(newer.refresh_token);
		expect(await env.works(newer.access_token)).toBe(false);
		expect(await env.works(older.access_token)).toBe(true);
		expect(await env.standing()).toBe(true);
		await expect(env.refresh(older.refresh_token)).resolves.toBeDefined();
	});

	it('a token older than chains alone: the grant closes, as before', async () => {
		const env = await chainOpened();
		const older = await asOlderRecords(env.store, () => env.signIn());
		await env.revoke(older.refresh_token);
		expect(await env.standing()).toBe(false);
		expect(env.types()).toContain('oauth.grant.revoked');
	});

	it('a store without the capability revokes the whole grant', async () => {
		const env = await chainOpened();
		delete (env.store as { revokeTokenChain?: unknown }).revokeTokenChain;
		const first = await env.signIn();
		const second = await env.signIn();
		await env.revoke(first.refresh_token);
		expect(await env.standing()).toBe(false);
		expect(await env.works(second.access_token)).toBe(false);
		expect(env.types()).toContain('oauth.grant.revoked');
		expect(env.types()).not.toContain('oauth.chain.revoked');
	});
});
