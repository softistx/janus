import { describe, expect, it } from 'bun:test';
import { bearer, resource, tokenRequest } from '../../test/flow';
import {
	account,
	consented,
	detailsSetup,
	payment,
} from './authorization-details.fixtures';

/** A token that holds `details` (and the scope `read` when `scope` says so) under a standing grant. */
async function opened(scope?: string) {
	const env = await detailsSetup({}, scope === undefined ? [] : ['read']);
	const { code, grantId } = await consented(env, {
		details: [payment, account],
		scope,
	});
	const { access_token } = await env.oauth.exchange(tokenRequest(code));
	const grant = await env.store.findGrant(grantId);
	if (grant === null) throw new Error('no grant');
	return { ...env, token: access_token, grant };
}

const principalOf = (env: Awaited<ReturnType<typeof opened>>) =>
	env.oauth.authenticate(bearer(env.token), { resource });

describe('a token is live while it keeps a scope or a detail', () => {
	it('lives on details alone', async () => {
		const env = await opened();
		const principal = await principalOf(env);
		expect(principal).toMatchObject({
			scopes: [],
			authorizationDetails: [payment, account],
		});
		expect(await env.oauth.introspect({ token: env.token })).toMatchObject({
			active: true,
		});
	});

	it('stops when every detail is withdrawn and it holds no scope', async () => {
		const env = await opened();
		const { authorizationDetails: _gone, ...without } = env.grant;
		await env.store.upsertGrant(without);
		expect(await principalOf(env)).toBeNull();
		expect(await env.oauth.introspect({ token: env.token })).toEqual({
			active: false,
		});
	});

	it('keeps the details that stand when some are withdrawn', async () => {
		const env = await opened();
		await env.store.upsertGrant({
			...env.grant,
			authorizationDetails: [account],
		});
		expect((await principalOf(env))?.authorizationDetails).toEqual([account]);
	});

	it('lives on a scope when every detail is withdrawn', async () => {
		const env = await opened('read');
		const { authorizationDetails: _gone, ...without } = env.grant;
		await env.store.upsertGrant(without);
		expect(await principalOf(env)).toMatchObject({
			scopes: ['read'],
			authorizationDetails: [],
		});
	});

	it('lives on details when its scope is withdrawn', async () => {
		const env = await opened('read');
		await env.store.upsertGrant({ ...env.grant, scopes: [] });
		expect(await principalOf(env)).toMatchObject({
			scopes: [],
			authorizationDetails: [payment, account],
		});
	});

	it('compares canonically: a detail re-encoded in the grant is no standing one', async () => {
		const env = await opened();
		await env.store.upsertGrant({
			...env.grant,
			authorizationDetails: [{ ...payment, amount: 99999 }],
		});
		expect(await principalOf(env)).toBeNull();
	});
});
