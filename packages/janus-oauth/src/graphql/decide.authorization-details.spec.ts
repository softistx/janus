import { describe, expect, it } from 'bun:test';
import { clientId, query, redirectUri } from '../../test/flow';
import {
	account,
	detailsResources,
	payment,
	refund,
	wire,
} from '../server/authorization-details.fixtures';
import { ask, codes, graphqlSetup, signedIn } from './graphql.fixtures';

/** The GraphQL setup on a server whose resource declares `payment` and `account`, with a client that opted in to both. */
async function detailsGraphql() {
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

type Env = Awaited<ReturnType<typeof detailsGraphql>>;

async function pending(
	env: Env,
	details: readonly object[] = [payment, account],
) {
	return (
		await env.oauth.authorize(
			query({
				// biome-ignore lint/style/useNamingConvention: an OAuth wire key
				authorization_details:
					details.length === 0 ? undefined : wire(...details),
			}),
		)
	).requestId;
}

const approve = `mutation ($id: ID!, $scopes: [String!], $details: String) {
	approveOAuthRequest(id: $id, scopes: $scopes, authorizationDetails: $details) { grantId }
}`;
const apps = 'query { connectedApps { id authorizationDetails } }';

const grantIdOf = (body: { data?: Record<string, unknown> | null }) =>
	((body.data ?? {})['approveOAuthRequest'] as { grantId: string }).grantId;

describe('approveOAuthRequest authorizationDetails', () => {
	it('allows all the details when none is selected', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env);
		const { body } = await ask(env.yoga, approve, token, { id });
		const grant = await env.store.findGrant(grantIdOf(body));
		expect(grant?.authorizationDetails).toEqual([payment, account]);
	});

	it('allows the selected details only, and the grant keeps exactly those', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env);
		const { body } = await ask(env.yoga, approve, token, {
			id,
			details: wire(account),
		});
		const grant = await env.store.findGrant(grantIdOf(body));
		expect(grant?.authorizationDetails).toEqual([account]);
		expect(grant?.scopes).toEqual(['read', 'write']);
	});

	it('allows no detail with "[]" while the scopes stand', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env);
		const { body } = await ask(env.yoga, approve, token, { id, details: '[]' });
		const grant = await env.store.findGrant(grantIdOf(body));
		expect(grant?.authorizationDetails ?? []).toEqual([]);
		expect(grant?.scopes).toEqual(['read', 'write']);
	});

	it('approves details alone with scopes: [] and a non-empty selection', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env);
		const { status, body } = await ask(env.yoga, approve, token, {
			id,
			scopes: [],
			details: wire(payment),
		});
		expect(status).toBe(200);
		const grant = await env.store.findGrant(grantIdOf(body));
		expect(grant?.scopes).toEqual([]);
		expect(grant?.authorizationDetails).toEqual([payment]);
	});

	it('approves details alone with scopes: [] and no selection (all the details), and refuses scopes: [] with "[]"', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env);
		const refused = await ask(env.yoga, approve, token, {
			id,
			scopes: [],
			details: '[]',
		});
		expect([refused.status, codes(refused.body)]).toEqual([
			400,
			['BAD_USER_INPUT'],
		]);
		expect(await env.oauth.request(id)).not.toBeNull();
		const { body } = await ask(env.yoga, approve, token, { id, scopes: [] });
		const grant = await env.store.findGrant(grantIdOf(body));
		expect(grant?.scopes).toEqual([]);
		expect(grant?.authorizationDetails).toEqual([payment, account]);
	});

	it('refuses a detail that was not asked for or was changed with BAD_USER_INPUT, and keeps the request', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env);
		for (const details of [wire(refund), wire(payment, refund)]) {
			const { status, body } = await ask(env.yoga, approve, token, {
				id,
				details,
			});
			expect([status, codes(body)]).toEqual([400, ['BAD_USER_INPUT']]);
		}
		expect(await env.oauth.request(id)).not.toBeNull();
	});

	it('refuses details when the request asked for none', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env, []);
		const { status, body } = await ask(env.yoga, approve, token, {
			id,
			details: wire(payment),
		});
		expect([status, codes(body)]).toEqual([400, ['BAD_USER_INPUT']]);
		expect(await env.oauth.request(id)).not.toBeNull();
	});

	it('refuses a selection that is not a JSON array of objects with BAD_USER_INPUT, echoing no value', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env);
		for (const details of [
			'not json',
			'{"type":"payment"}',
			'[1]',
			`[{"type":"payment","note":"${'x'.repeat(9000)}"}]`,
		]) {
			const { status, body } = await ask(env.yoga, approve, token, {
				id,
				details,
			});
			expect([status, codes(body)]).toEqual([400, ['BAD_USER_INPUT']]);
			expect(JSON.stringify(body)).not.toContain('xxxx');
		}
		expect(await env.oauth.request(id)).not.toBeNull();
	});
});

describe('OAuthConnectedApp authorizationDetails', () => {
	it('shows what was granted as a JSON array string: the subset the viewer allowed', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env);
		await ask(env.yoga, approve, token, { id, details: wire(account) });
		const { body } = await ask(env.yoga, apps, token);
		const [app] = (body.data ?? {})['connectedApps'] as {
			authorizationDetails: string;
		}[];
		expect(JSON.parse(String(app?.authorizationDetails))).toEqual([account]);
	});

	it('is null for a grant that holds none', async () => {
		const env = await detailsGraphql();
		const { token } = await signedIn(env);
		const id = await pending(env, []);
		await ask(env.yoga, approve, token, { id });
		const { body } = await ask(env.yoga, apps, token);
		expect(body.data?.['connectedApps']).toMatchObject([
			{ authorizationDetails: null },
		]);
	});
});
