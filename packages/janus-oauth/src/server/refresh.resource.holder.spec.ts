/** A refresh whose `resource` adds a query, under DPoP and under the reuse grace. */

import { describe, expect, it } from 'bun:test';
import { refreshOf, refused, resource, tokenRequest } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { dpopOf, dpopSetup, holder } from './dpop/endpoint-proof.fixtures';
import { refreshRequest } from './refresh.fixtures';
import { graceRotated } from './refresh.grace.fixtures';

const asked = `${resource}?item=1`;

describe('a DPoP-bound refresh with a query added to the resource', () => {
	it('stays bound to the same key, and another key is refused', async () => {
		const env = await dpopSetup();
		const proved = async () => dpopOf(await env.key.sign());
		const first = refreshOf(
			await env.oauth.exchange(
				tokenRequest(await env.newCode()),
				null,
				await proved(),
			),
		);
		const request = refreshRequest(first, { resource: asked });
		const other = await holder(env.clock.now());

		expect(
			await refused(
				env.oauth.exchange(request, null, dpopOf(await other.sign())),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
		const answer = await env.oauth.exchange(request, null, await proved());

		expect(answer.token_type).toBe('DPoP');
		for (const record of [
			await env.store.findAccessToken(hashOAuthSecret(answer.access_token)),
			await env.store.findRefreshToken(hashOAuthSecret(refreshOf(answer))),
		]) {
			expect(record).toMatchObject({ jkt: env.key.jkt, resource });
		}
	});
});

describe('a tolerated reuse with a query added to the resource', () => {
	it('answers a pair for the held resource, the grant standing', async () => {
		const env = await graceRotated();

		const answer = await env.refresh(env.spent, { resource: asked });

		expect(await env.works(answer)).toBe(true);
		expect(
			await env.store.findRefreshToken(hashOAuthSecret(answer.refresh_token)),
		).toMatchObject({ resource });
		expect(await env.standing()).toBe(true);
		expect(env.reuses()).toMatchObject([{ data: { tolerated: true } }]);
	});
});
