import { describe, expect, it } from 'bun:test';
import { otherResource, resource, setup } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { storeVariant } from './exchange.fixtures';
import {
	exchangerId,
	type PolicySpec,
	policyOption,
	withExchanger,
} from './grant.fixtures';
import { ACCESS_TOKEN_TYPE } from './token-pair';

async function wire(answer?: PolicySpec) {
	const seen: Parameters<ReturnType<typeof policyOption>['policy']>[0][] = [];
	const env = await withExchanger(
		setup({ tokenExchange: policyOption(answer, seen) }),
	);
	const record = (token: string) =>
		env.store.findAccessToken(hashOAuthSecret(token));
	return { ...env, seen, record };
}

describe('the token exchange grant: delegation', () => {
	it('issues an access token for the subject user, acted by the exchanging client', async () => {
		const env = await wire();
		const { token, grantId } = await env.issue();
		const answer = await env.exchange(token);
		expect(answer).toMatchObject({
			token_type: 'Bearer',
			issued_token_type: ACCESS_TOKEN_TYPE,
			scope: 'read write',
			expires_in: 3600,
		});
		expect('refresh_token' in answer).toBe(false);
		expect(await env.record(answer.access_token)).toMatchObject({
			userId: env.owner.id,
			clientId: exchangerId,
			grantId,
			resource,
			scopes: ['read', 'write'],
			actor: { sub: exchangerId, clientId: exchangerId },
			revokedAt: null,
		});
	});

	it('takes the actor token user as the actor when one is sent', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const actor = await storeVariant(env, (await env.issue(env.bob)).token, {
			clientId: exchangerId,
		});
		const answer = await env.exchange(token, { actor_token: actor });
		expect((await env.record(answer.access_token))?.actor).toEqual({
			sub: env.bob.id,
			clientId: exchangerId,
		});
	});

	it('gives the policy validated data only, the actor as null without an actor token', async () => {
		const env = await wire();
		const { token } = await env.issue();
		await env.exchange(token, { scope: 'read' });
		expect(env.seen).toEqual([
			{
				clientId: exchangerId,
				subject: {
					userId: env.owner.id,
					clientId: 'client-1',
					scopes: ['read', 'write'],
					resource,
				},
				actor: null,
				scopes: ['read'],
				resource,
			},
		]);
	});

	it('lives under the subject token grant: revoking the grant revokes it', async () => {
		const env = await wire();
		const { token, grantId } = await env.issue();
		const answer = await env.exchange(token);
		await env.store.revokeGrant(grantId, env.clock.now());
		const found = await env.oauth.introspect({ token: answer.access_token });
		expect(found).toEqual({ active: false });
	});
});

describe('the token exchange grant: impersonation', () => {
	it('stores no actor when the policy answers impersonation', async () => {
		const env = await wire({ mode: 'impersonation' });
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		const record = await env.record(answer.access_token);
		expect(record).toMatchObject({
			userId: env.owner.id,
			clientId: exchangerId,
		});
		expect(record?.actor).toBeUndefined();
	});
});

describe('the token exchange grant: scope, resource and lifetime', () => {
	it('narrows to the requested scope, never widens', async () => {
		const env = await wire();
		const { token } = await env.issue(env.owner, ['read']);
		expect((await env.exchange(token)).scope).toBe('read');
		expect((await env.exchange(token, { scope: 'read' })).scope).toBe('read');
	});

	it('cuts the scopes to what the target resource offers', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token, { resource: otherResource });
		expect(answer.scope).toBe('read');
		expect((await env.record(answer.access_token))?.resource).toBe(
			otherResource,
		);
	});

	it('accepts an audience that is a configured resource URL', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token, { audience: otherResource });
		expect((await env.record(answer.access_token))?.resource).toBe(
			otherResource,
		);
	});

	it("can only narrow with the policy's scopes", async () => {
		const env = await wire({ mode: 'delegation', scopes: ['write', 'admin'] });
		const { token } = await env.issue();
		expect((await env.exchange(token)).scope).toBe('write');
	});

	it('never outlives the subject token', async () => {
		const env = await wire();
		const { token } = await env.issue();
		env.clock.advance(40 * 60_000);
		const answer = await env.exchange(token);
		expect(answer.expires_in).toBe(20 * 60);
		const subject = await env.record(token);
		expect((await env.record(answer.access_token))?.expiresAt).toEqual(
			subject?.expiresAt as Date,
		);
	});

	it('accepts the access-token URN as requested_token_type', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token, {
			requested_token_type: ACCESS_TOKEN_TYPE,
		});
		expect(answer.issued_token_type).toBe(ACCESS_TOKEN_TYPE);
	});
});
