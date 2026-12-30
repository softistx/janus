/** The server specs over MongoDB (`undo`, refresh): a server, one user and one client. Specs only. */

import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import {
	createOAuthServer,
	type OAuthEvent,
	type OAuthServerOptions,
	type OAuthStore,
} from '@softistx/janus-oauth';
import { z } from 'zod';
import { createMongoOAuth, syncMongoOAuth } from '../src/index';
import type { TestServer } from './server';

const RESOURCE = 'https://api.example.test';
const REDIRECT = 'https://app.example.test/cb';
const VERIFIER = 'v'.repeat(64);
const CHALLENGE = new Bun.CryptoHasher('sha256')
	.update(VERIFIER)
	.digest('base64url');

export async function setup(
	server: TestServer,
	name: string,
	lifetimes: OAuthServerOptions['lifetimes'] = {},
) {
	const events: OAuthEvent[] = [];
	const db = server.client.db(name);
	await syncMongoOAuth(db);
	const store = createMongoOAuth(db);
	// Far ahead, so no TTL index removes a record under a spec.
	const clock = fixedClock(Date.UTC(2126, 0, 1));
	const auth = janus({
		user: z.strictObject({ email: z.email() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
	});
	const oauth = createOAuthServer({
		auth,
		store,
		issuer: 'https://id.example.test',
		lifetimes,
		resources: {
			[RESOURCE]: {
				scopes: ['read', 'write'],
				authorizationDetails: {
					payment: { schema: z.looseObject({ type: z.literal('payment') }) },
				},
			},
		},
		deviceAuthorization: { verificationUri: 'https://id.example.test/device' },
		events: (event) => {
			events.push(event);
		},
		clock,
	});
	await store.upsertClient({
		id: 'client-1',
		name: 'Example client',
		redirectUris: [REDIRECT],
		source: 'registered',
		createdAt: clock.now(),
		expiresAt: null,
		grantTypes: [
			'authorization_code',
			'urn:ietf:params:oauth:grant-type:device_code',
		],
		authorizationDetailsTypes: ['payment'],
	});
	const user = await auth.create({ email: 'ada@example.test' });
	const tick = () => clock.advance(6_000);

	async function consent(
		scope: string,
		extra: Record<string, string> = {},
		options: Parameters<typeof oauth.approve>[2] = {},
	) {
		const { requestId } = await oauth.authorize({
			response_type: 'code',
			client_id: 'client-1',
			redirect_uri: REDIRECT,
			resource: RESOURCE,
			scope,
			state: 'xyz',
			code_challenge: CHALLENGE,
			code_challenge_method: 'S256',
			...extra,
		});
		const answer = await oauth.approve(user, requestId, options);
		const code = new URL(answer.redirectTo).searchParams.get('code') ?? '';
		return { ...answer, code };
	}

	const exchange = (code: string) =>
		oauth.exchangeCode({
			grant_type: 'authorization_code',
			code,
			redirect_uri: REDIRECT,
			client_id: 'client-1',
			resource: RESOURCE,
			code_verifier: VERIFIER,
		});

	const refresh = (token: string) =>
		oauth.exchangeRefreshToken({
			grant_type: 'refresh_token',
			refresh_token: token,
			client_id: 'client-1',
		});

	async function device(scope: string, extra: Record<string, string> = {}) {
		const started = await oauth.authorizeDevice({
			client_id: 'client-1',
			resource: RESOURCE,
			scope,
			...extra,
		});
		const approve = () => oauth.approveDevice(user, started.user_code, {});
		const poll = () => {
			tick();
			return oauth.exchangeDeviceCode({
				grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
				device_code: started.device_code,
				client_id: 'client-1',
			});
		};
		return { approve, poll };
	}

	const active = async (token: string) =>
		(await oauth.introspect({ token })).active;

	return {
		store,
		db,
		events,
		oauth,
		user,
		tick,
		consent,
		exchange,
		refresh,
		device,
		active,
	};
}

/** Runs `hook` once, just before the next write to a grant, whichever store method makes it. */
export function beforeWrite(store: OAuthStore, hook: () => unknown): void {
	const { upsertGrant, restoreGrant, revokeGrant } = store;
	if (restoreGrant === undefined) {
		throw new Error('the store has no restoreGrant');
	}
	const unpatch = () =>
		Object.assign(store, { upsertGrant, restoreGrant, revokeGrant });
	const first = async () => {
		unpatch();
		await hook();
	};
	const patched: Partial<OAuthStore> = {
		upsertGrant: async (record) => {
			await first();
			return upsertGrant.call(store, record);
		},
		restoreGrant: async (left, previous, at) => {
			await first();
			return restoreGrant.call(store, left, previous, at);
		},
		revokeGrant: async (id, at, options) => {
			await first();
			return revokeGrant.call(store, id, at, options);
		},
	};
	Object.assign(store, patched);
}

export const detailed = {
	authorization_details: JSON.stringify([{ type: 'payment', amount: 10 }]),
};
