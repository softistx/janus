import { describe, expect, it } from 'bun:test';
import { clientId, query, redirectUri } from '../../test/flow';
import {
	account,
	detailsResources,
	payment,
	wire,
} from '../server/authorization-details.fixtures';
import { ask, graphqlSetup, signedIn } from './graphql.fixtures';

const document = `query ($id: ID!) { oauthRequest(id: $id) { authorizationDetails } }`;

async function setupWithDetails() {
	const env = await graphqlSetup(
		{},
		{ server: { resources: detailsResources() } },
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
	return env;
}

describe('oauthRequest authorizationDetails', () => {
	it('returns the validated details as a JSON array string', async () => {
		const env = await setupWithDetails();
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(
			// biome-ignore lint/style/useNamingConvention: an OAuth wire key
			query({ authorization_details: wire(payment, account) }),
		);
		const { body } = await ask(env.yoga, document, token, { id: requestId });
		const view = body.data?.['oauthRequest'] as {
			authorizationDetails: string;
		};
		expect(JSON.parse(view.authorizationDetails)).toEqual([payment, account]);
	});

	it('is null for a request that asked for none', async () => {
		const env = await setupWithDetails();
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { body } = await ask(env.yoga, document, token, { id: requestId });
		expect(body.data?.['oauthRequest']).toEqual({ authorizationDetails: null });
	});
});
