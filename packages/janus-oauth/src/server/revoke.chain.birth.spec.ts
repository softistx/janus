/** When the grant closes with its last chain: by the chain's birth, not by the presented token's age. */

import { describe, expect, it } from 'bun:test';
import { tokenRequest, withRefresh } from '../../test/flow';
import { asForeignChain, chainOpened } from './revoke.chain.fixtures';

describe('revoke a refresh token: a consent given after its chain was born', () => {
	it('keeps the grant for the code, though the chain rotated since', async () => {
		const env = await chainOpened();
		const first = await env.signIn();
		const code = await env.approve();
		const rotated = await env.refresh(first.refresh_token);
		await env.revoke(rotated.refresh_token);
		expect(await env.works(rotated.access_token)).toBe(false);
		expect(await env.standing()).toBe(true);
		const second = await env.exchangeCode(code);
		expect(await env.works(second.access_token)).toBe(true);
		expect(env.types()).not.toContain('oauth.grant.revoked');

		await env.revoke(second.refresh_token);
		expect(await env.standing()).toBe(false);
		expect(env.types()).toContain('oauth.grant.revoked');
	});

	it('closes the grant of a chain born in the millisecond of its consent', async () => {
		const env = await chainOpened();
		const code = await env.approve();
		const tokens = withRefresh(
			await env.oauth.exchangeCode(tokenRequest(code)),
		);
		await env.revoke(tokens.refresh_token);
		expect(await env.standing()).toBe(false);
	});

	describe('a chainId that tells no time: the age of the presented token', () => {
		it('keeps a grant consented again since it was issued', async () => {
			const env = await chainOpened();
			const first = await asForeignChain(env.store, 'custom-1', () =>
				env.signIn(),
			);
			await env.approve();
			await env.revoke(first.refresh_token);
			expect(await env.standing()).toBe(true);
		});

		it('closes a grant not consented again since', async () => {
			const env = await chainOpened();
			const first = await asForeignChain(env.store, 'custom-1', () =>
				env.signIn(),
			);
			await env.approve();
			const rotated = await env.refresh(first.refresh_token);
			await env.revoke(rotated.refresh_token);
			expect(await env.standing()).toBe(false);
		});
	});
});
