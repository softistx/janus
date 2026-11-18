import { describe, expect, it } from 'bun:test';
import { query } from '../../test/flow';
import { ask, graphqlSetup, signedIn } from './graphql.fixtures';

const document = `query ($id: ID!) { oauthRequest(id: $id) { acrValues maxAge prompt loginHint } }`;

describe('oauthRequest authentication hints', () => {
	it('returns acrValues, maxAge, prompt and loginHint', async () => {
		const env = await graphqlSetup();
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(
			query({
				// biome-ignore lint/style/useNamingConvention: OAuth wire keys
				acr_values: 'urn:example:mfa',
				// biome-ignore lint/style/useNamingConvention: OAuth wire keys
				max_age: '0',
				prompt: 'login',
				// biome-ignore lint/style/useNamingConvention: OAuth wire keys
				login_hint: 'ada@example.test',
			}),
		);
		const { body } = await ask(env.yoga, document, token, { id: requestId });
		expect(body.data?.['oauthRequest']).toEqual({
			acrValues: ['urn:example:mfa'],
			maxAge: 0,
			prompt: ['login'],
			loginHint: 'ada@example.test',
		});
	});

	it('returns empty lists and nulls when the request sent none', async () => {
		const env = await graphqlSetup();
		const { token } = await signedIn(env);
		const { requestId } = await env.oauth.authorize(query());
		const { body } = await ask(env.yoga, document, token, { id: requestId });
		expect(body.data?.['oauthRequest']).toEqual({
			acrValues: [],
			maxAge: null,
			prompt: [],
			loginHint: null,
		});
	});
});
