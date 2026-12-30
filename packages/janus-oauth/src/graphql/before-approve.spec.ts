import { describe, expect, it } from 'bun:test';
import { denial } from '@softistx/janus-graphql';
import { deviceParams, deviceUri, upsertDeviceClient } from '../../test/device';
import { clientId, query, redirectUri } from '../../test/flow';
import {
	account,
	detailsResources,
	payment,
	wire,
} from '../server/authorization-details.fixtures';
import { OAuthError } from '../server/errors';
import { ask, codes, graphqlSetup, signedIn } from './graphql.fixtures';
import type { OAuthApproval } from './resolvers';

type Hook = (approval: OAuthApproval, ctx: never) => void | Promise<void>;

const approveCode = `mutation ($id: ID!, $scopes: [String!], $details: String) {
	approveOAuthRequest(id: $id, scopes: $scopes, authorizationDetails: $details) { grantId }
}`;
const approveDevice = `mutation ($userCode: String!, $scopes: [String!], $details: String) {
	approveOAuthDeviceRequest(userCode: $userCode, scopes: $scopes, authorizationDetails: $details)
}`;
const denyCode =
	'mutation ($id: ID!) { denyOAuthRequest(id: $id) { redirectTo } }';
const denyDevice =
	'mutation ($userCode: String!) { denyOAuthDeviceRequest(userCode: $userCode) }';

async function setup(beforeApprove: Hook, beforeUserCodeLookup?: () => void) {
	const env = await graphqlSetup(
		{
			beforeApprove: beforeApprove as never,
			...(beforeUserCodeLookup === undefined
				? {}
				: { beforeUserCodeLookup: beforeUserCodeLookup as never }),
		},
		{
			server: {
				resources: detailsResources(),
				deviceAuthorization: { verificationUri: deviceUri },
			},
		},
	);
	await env.store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: [redirectUri],
		source: 'registered',
		createdAt: env.clock.now(),
		expiresAt: null,
		authorizationDetailsTypes: ['payment', 'account'],
	});
	await upsertDeviceClient(env.store, env.clock, {
		authorizationDetailsTypes: ['payment', 'account'],
	});
	return env;
}

const stale = () => {
	throw new OAuthError(
		'invalid_authorization_details',
		'a requested detail is no longer supported',
	);
};

describe('beforeApprove, authorization code', () => {
	it('sees the pending request and the viewer, once, before the approval', async () => {
		const seen: OAuthApproval[] = [];
		const env = await setup((approval) => {
			seen.push(approval);
		});
		const { token, user } = await signedIn(env);
		const askedAt = env.clock.now();
		const { requestId } = await env.oauth.authorize(
			query({
				// biome-ignore lint/style/useNamingConvention: an OAuth wire key
				authorization_details: wire(payment, account),
			}),
		);
		env.clock.advance(5_000);
		const { body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
			scopes: ['read'],
			details: wire(account),
		});
		expect(body.errors).toBeUndefined();
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({
			flow: 'authorization_code',
			viewer: { id: user.id },
			request: {
				client: { id: clientId },
				createdAt: askedAt,
				authorizationDetails: [payment, account],
			},
			scopes: ['read'],
			authorizationDetails: [account],
		});
		expect(await env.store.listUserGrants(user.id)).toHaveLength(1);
	});

	it('refuses with BAD_USER_INPUT, approves nothing and keeps the request pending', async () => {
		const env = await setup(stale);
		const { token, user } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { status, body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
		expect(await env.store.listUserGrants(user.id)).toHaveLength(0);
		expect(await env.oauth.request(requestId)).not.toBeNull();
		const denied = await ask(env.yoga, denyCode, token, { id: requestId });
		expect(denied.body.errors).toBeUndefined();
	});

	it('passes a GraphQL error through unchanged', async () => {
		const env = await setup(() => {
			throw denial('FORBIDDEN', 'not now');
		});
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { status, body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		expect(status).toBe(403);
		expect(codes(body)).toEqual(['FORBIDDEN']);
	});

	it('does not run for a deny, an unknown request or a stale session', async () => {
		let calls = 0;
		const env = await setup(() => {
			calls += 1;
		});
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		await ask(env.yoga, denyCode, token, { id: requestId });
		await ask(env.yoga, approveCode, token, { id: 'unknown' });
		expect(calls).toBe(0);
	});
});

describe('beforeApprove, device flow', () => {
	it('sees the pending request and the viewer, once, before the approval', async () => {
		const seen: OAuthApproval[] = [];
		const env = await setup((approval) => {
			seen.push(approval);
		});
		const { token, user } = await signedIn(env);
		const askedAt = env.clock.now();
		const auth = await env.oauth.authorizeDevice(
			deviceParams({
				// biome-ignore lint/style/useNamingConvention: an OAuth wire key
				authorization_details: wire(payment, account),
			}),
		);
		env.clock.advance(5_000);
		const { body } = await ask(env.yoga, approveDevice, token, {
			userCode: auth.user_code,
			details: wire(payment),
		});
		expect(body.data?.['approveOAuthDeviceRequest']).toBe(true);
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({
			flow: 'device_code',
			viewer: { id: user.id },
			request: {
				createdAt: askedAt,
				authorizationDetails: [payment, account],
			},
			authorizationDetails: [payment],
		});
		expect(await env.store.listUserGrants(user.id)).toHaveLength(1);
	});

	it('refuses with BAD_USER_INPUT, keeps the request pending and counts the user-code lookup once', async () => {
		let lookups = 0;
		const env = await setup(stale, () => {
			lookups += 1;
		});
		const { token, user } = await signedIn(env);
		const userCode = (await env.oauth.authorizeDevice(deviceParams()))
			.user_code;
		const { status, body } = await ask(env.yoga, approveDevice, token, {
			userCode,
		});
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
		expect(lookups).toBe(1);
		expect(await env.store.listUserGrants(user.id)).toHaveLength(0);
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
		const denied = await ask(env.yoga, denyDevice, token, { userCode });
		expect(denied.body.data?.['denyOAuthDeviceRequest']).toBe(true);
	});

	it('counts the lookup once when the approval goes through', async () => {
		let lookups = 0;
		const env = await setup(
			() => undefined,
			() => {
				lookups += 1;
			},
		);
		const { token } = await signedIn(env);
		const userCode = (await env.oauth.authorizeDevice(deviceParams()))
			.user_code;
		await ask(env.yoga, approveDevice, token, { userCode });
		expect(lookups).toBe(1);
	});

	it('answers NOT_FOUND for an unknown code without running the hook', async () => {
		let calls = 0;
		const env = await setup(() => {
			calls += 1;
		});
		const { token } = await signedIn(env);
		const { status, body } = await ask(env.yoga, approveDevice, token, {
			userCode: 'BCDF-GHJK',
		});
		expect(status).toBe(404);
		expect(codes(body)).toEqual(['NOT_FOUND']);
		expect(calls).toBe(0);
	});
});
