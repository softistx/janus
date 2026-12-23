import { describe, expect, it } from 'bun:test';
import { denial } from '@softistx/janus-graphql';
import {
	deviceParams,
	deviceUri,
	pollParams,
	upsertDeviceClient,
} from '../../test/device';
import {
	clientId,
	codeOf,
	query,
	redirectUri,
	tokenRequest,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import {
	ask,
	type Body,
	codes,
	graphqlSetup,
	signedIn,
} from './graphql.fixtures';
import type { OAuthApproval, OAuthApproveOptions } from './resolvers';

type Hook = (
	approval: OAuthApproval,
	ctx: never,
) => OAuthApproveOptions | undefined | Promise<OAuthApproveOptions | undefined>;

const approveCode =
	'mutation ($id: ID!) { approveOAuthRequest(id: $id) { redirectTo } }';
const approveDevice =
	'mutation ($userCode: String!) { approveOAuthDeviceRequest(userCode: $userCode) }';
const authTime = new Date(Date.UTC(2026, 10, 3, 11));
const given = { amr: ['pwd', 'otp'], acr: 'mfa', authTime };

function redirectOf(body: Body): string {
	const data = body.data?.['approveOAuthRequest'] as
		| { redirectTo: string }
		| undefined;
	if (data === undefined) throw new Error('no approval answered');
	return data.redirectTo;
}

async function setup(approveOptions?: Hook) {
	const env = await graphqlSetup(
		approveOptions === undefined
			? {}
			: { approveOptions: approveOptions as never },
		{ server: { deviceAuthorization: { verificationUri: deviceUri } } },
	);
	await env.store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: [redirectUri],
		source: 'registered',
		createdAt: env.clock.now(),
		expiresAt: null,
	});
	await upsertDeviceClient(env.store, env.clock);
	return env;
}

describe('approveOptions, authorization code', () => {
	it('sets amr, acr and authTime on the code and the tokens, once, with the pending request', async () => {
		const seen: OAuthApproval[] = [];
		const env = await setup(async (approval) => {
			seen.push(approval);
			return given;
		});
		const { token, user } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(
			query({
				// biome-ignore lint/style/useNamingConvention: OAuth wire keys
				acr_values: 'mfa',
				// biome-ignore lint/style/useNamingConvention: OAuth wire keys
				max_age: '300',
				// biome-ignore lint/style/useNamingConvention: OAuth wire keys
				login_hint: 'ada',
			}),
		);
		const { body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		expect(body.errors).toBeUndefined();
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({
			flow: 'authorization_code',
			viewer: { id: user.id },
			request: { acrValues: ['mfa'], maxAge: 300, loginHint: 'ada' },
		});
		const redirectTo = redirectOf(body);
		const tokens = await env.oauth.exchange(tokenRequest(codeOf(redirectTo)));
		expect(
			await env.store.findAccessToken(hashOAuthSecret(tokens.access_token)),
		).toMatchObject(given);
	});

	it('passes the sid an approveOptions answer gives to the code and the tokens', async () => {
		const env = await setup(() => ({ sid: 'ses_from_app' }));
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		expect(body.errors).toBeUndefined();
		const tokens = await env.oauth.exchange(
			tokenRequest(codeOf(redirectOf(body))),
		);
		expect(
			await env.store.findAccessToken(hashOAuthSecret(tokens.access_token)),
		).toMatchObject({ sid: 'ses_from_app' });
	});

	it('keeps today behaviour when it answers undefined', async () => {
		const env = await setup(() => undefined);
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		const redirectTo = redirectOf(body);
		const tokens = await env.oauth.exchange(tokenRequest(codeOf(redirectTo)));
		const record = await env.store.findAccessToken(
			hashOAuthSecret(tokens.access_token),
		);
		expect(record).not.toHaveProperty('amr');
		expect(record).not.toHaveProperty('acr');
	});

	it('records no authTime when it answers null, never the session one', async () => {
		const env = await setup(() => ({ authTime: null }));
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		const tokens = await env.oauth.exchange(
			tokenRequest(codeOf(redirectOf(body))),
		);
		const record = await env.store.findAccessToken(
			hashOAuthSecret(tokens.access_token),
		);
		expect(record).not.toBeNull();
		expect(record).not.toHaveProperty('authTime');
	});

	it('answers BAD_USER_INPUT to null on a max_age request, which stays pending', async () => {
		const env = await setup(() => ({ authTime: null }));
		const { token, user } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(
			// biome-ignore lint/style/useNamingConvention: OAuth wire keys
			query({ max_age: '300' }),
		);
		const { status, body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
		expect(await env.store.listUserGrants(user.id)).toHaveLength(0);
		expect(await env.oauth.request(requestId)).not.toBeNull();
	});

	it('maps a thrown GraphQL error and leaves the request pending', async () => {
		const env = await setup(() => {
			throw denial('FORBIDDEN', 'no');
		});
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { status, body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		expect(status).toBe(403);
		expect(codes(body)).toEqual(['FORBIDDEN']);
		expect(await env.oauth.request(requestId)).not.toBeNull();
	});
});

describe('approveOptions, bad answer', () => {
	it('refuses a non-array amr and approves nothing', async () => {
		const env = await setup(() => ({ amr: 'pwd' }) as never);
		const { token, user } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { body } = await ask(env.yoga, approveCode, token, {
			id: requestId,
		});
		expect(body.errors).toBeDefined();
		expect(await env.store.listUserGrants(user.id)).toHaveLength(0);
	});
});

describe('approveOptions, device flow', () => {
	it('maps a thrown GraphQL error and leaves the code pending', async () => {
		const env = await setup(() => {
			throw denial('FORBIDDEN', 'no');
		});
		const { token } = await signedIn(env);
		const asked = await env.oauth.authorizeDevice(deviceParams());
		const { status, body } = await ask(env.yoga, approveDevice, token, {
			userCode: asked.user_code,
		});
		expect(status).toBe(403);
		expect(codes(body)).toEqual(['FORBIDDEN']);
		expect(await env.oauth.deviceRequest(asked.user_code)).not.toBeNull();
	});

	it('records no authTime on the device tokens when it answers null', async () => {
		const env = await setup(() => ({ authTime: null }));
		const { token } = await signedIn(env);
		const asked = await env.oauth.authorizeDevice(deviceParams());
		await ask(env.yoga, approveDevice, token, {
			userCode: asked.user_code,
		});
		const tokens = await env.oauth.exchangeDeviceCode(
			pollParams(asked.device_code),
		);
		const record = await env.store.findAccessToken(
			hashOAuthSecret(tokens.access_token),
		);
		expect(record).not.toBeNull();
		expect(record).not.toHaveProperty('authTime');
	});

	it('sets amr, acr and authTime on the device tokens, once', async () => {
		const seen: OAuthApproval[] = [];
		const env = await setup((approval) => {
			seen.push(approval);
			return given;
		});
		const { token, user } = await signedIn(env);
		const asked = await env.oauth.authorizeDevice(deviceParams());
		const { body } = await ask(env.yoga, approveDevice, token, {
			userCode: asked.user_code,
		});
		expect(body.data?.['approveOAuthDeviceRequest']).toBe(true);
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({
			flow: 'device_code',
			viewer: { id: user.id },
		});
		const tokens = await env.oauth.exchangeDeviceCode(
			pollParams(asked.device_code),
		);
		expect(
			await env.store.findAccessToken(hashOAuthSecret(tokens.access_token)),
		).toMatchObject(given);
	});
});
