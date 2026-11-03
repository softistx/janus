import { describe, expect, it } from 'bun:test';
import {
	clientId,
	query,
	redirectUri,
	resource,
} from '../server/flow.fixtures';
import {
	ask,
	codes,
	graphqlSetup,
	pendingRequest,
	signedIn,
} from './graphql.fixtures';

const document = `query ($id: ID!) { oauthRequest(id: $id) {
	id resource redirectUri redirectHost expiresAt
	client { id name url host }
	scopes { name label }
} }`;

describe('oauthRequest', () => {
	it('shows what the consent screen needs, with the labels the app mapped', async () => {
		const env = await graphqlSetup({ scopeLabels: { read: 'Read your data' } });
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);

		const { status, body } = await ask(env.yoga, document, token, { id });

		expect(status).toBe(200);
		expect(body.data?.['oauthRequest']).toEqual({
			id,
			resource,
			redirectUri,
			redirectHost: 'client.example.test',
			expiresAt: expect.any(String),
			client: { id: clientId, name: 'Example client', url: null, host: null },
			scopes: [
				{ name: 'read', label: 'Read your data' },
				{ name: 'write', label: 'write' },
			],
		});
	});

	it('gives the url and host of a client whose id is a URL', async () => {
		const env = await graphqlSetup();
		const { token } = await signedIn(env);
		await env.store.upsertClient({
			id: 'https://app.example.test/client.json',
			name: 'Document client',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: env.clock.now(),
			expiresAt: null,
		});
		const { requestId } = await env.oauth.authorize(
			// biome-ignore lint/style/useNamingConvention: an OAuth wire key
			query({ client_id: 'https://app.example.test/client.json' }),
		);

		const { body } = await ask(env.yoga, document, token, { id: requestId });

		expect(body.data?.['oauthRequest']).toMatchObject({
			client: {
				id: 'https://app.example.test/client.json',
				url: 'https://app.example.test/client.json',
				host: 'app.example.test',
			},
		});
	});

	it('refuses an anonymous request with UNAUTHENTICATED', async () => {
		const env = await graphqlSetup();
		const id = await pendingRequest(env);
		const { status, body } = await ask(env.yoga, document, undefined, { id });
		expect(status).toBe(401);
		expect(codes(body)).toEqual(['UNAUTHENTICATED']);
	});

	it('answers NOT_FOUND for an unknown request', async () => {
		const env = await graphqlSetup();
		const { token } = await signedIn(env);
		const { status, body } = await ask(env.yoga, document, token, {
			id: 'nope',
		});
		expect(status).toBe(404);
		expect(codes(body)).toEqual(['NOT_FOUND']);
	});

	it("refuses another viewer's request as NOT_FOUND when ownsRequest says no", async () => {
		const seen: string[] = [];
		const env = await graphqlSetup({
			ownsRequest: (viewer) => {
				seen.push(viewer.id);
				return viewer.id === mine;
			},
		});
		const ada = await signedIn(env);
		const eve = await signedIn(env, 'eve@example.test');
		const mine = ada.user.id;
		const id = await pendingRequest(env);

		const own = await ask(env.yoga, document, ada.token, { id });
		const other = await ask(env.yoga, document, eve.token, { id });

		expect(own.body.errors).toBeUndefined();
		expect(other.status).toBe(404);
		expect(codes(other.body)).toEqual(['NOT_FOUND']);
		expect(seen).toEqual([ada.user.id, eve.user.id]);
	});

	it('refuses a user of another type with FORBIDDEN', async () => {
		const env = await graphqlSetup({ userType: 'staff' });
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { body } = await ask(env.yoga, document, token, { id });
		expect(codes(body)).toEqual(['FORBIDDEN']);
	});
});
