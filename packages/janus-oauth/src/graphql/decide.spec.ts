import { describe, expect, it } from 'bun:test';
import { codeOf, redirectUri } from '../../test/flow';
import {
	ask,
	codes,
	graphqlSetup,
	pendingRequest,
	signedIn,
} from './graphql.fixtures';

const approve = `mutation ($id: ID!, $scopes: [String!]) {
	approveOAuthRequest(id: $id, scopes: $scopes) { redirectTo grantId }
}`;
const deny =
	'mutation ($id: ID!) { denyOAuthRequest(id: $id) { redirectTo grantId } }';

describe('approveOAuthRequest', () => {
	it('records the grant and answers where to redirect, with the code', async () => {
		const env = await graphqlSetup();
		const { token, user } = await signedIn(env);
		const id = await pendingRequest(env);

		const { body } = await ask(env.yoga, approve, token, {
			id,
			scopes: ['read'],
		});

		const decision = body.data?.['approveOAuthRequest'] as {
			redirectTo: string;
			grantId: string;
		};
		expect(decision.redirectTo.startsWith(`${redirectUri}?`)).toBe(true);
		expect(codeOf(decision.redirectTo)).toBeString();
		expect(await env.store.findGrant(decision.grantId)).toMatchObject({
			userId: user.id,
			scopes: ['read'],
		});
		expect(await env.oauth.request(id)).toBeNull();
	});

	it('refuses an anonymous request with UNAUTHENTICATED, and keeps the request', async () => {
		const env = await graphqlSetup();
		const id = await pendingRequest(env);
		const { status, body } = await ask(env.yoga, approve, undefined, { id });
		expect(status).toBe(401);
		expect(codes(body)).toEqual(['UNAUTHENTICATED']);
		expect(await env.oauth.request(id)).not.toBeNull();
	});

	it('refuses an empty scopes list with BAD_USER_INPUT, and keeps the request pending', async () => {
		const env = await graphqlSetup();
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { status, body } = await ask(env.yoga, approve, token, {
			id,
			scopes: [],
		});
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
		expect(await env.oauth.request(id)).not.toBeNull();
	});

	it('asks for a step-up when the session is older than freshWithin, and approves after it', async () => {
		const env = await graphqlSetup({ freshWithin: '5m' });
		const { token, user } = await signedIn(env);
		const id = await pendingRequest(env);
		env.clock.advance(6 * 60_000);

		const refused = await ask(env.yoga, approve, token, { id });
		expect(refused.status).toBe(403);
		expect(codes(refused.body)).toEqual(['STEP_UP_REQUIRED']);
		expect(await env.oauth.request(id)).not.toBeNull();

		// The application's step-up (an authenticator app's code when the account has
		// a second factor; core decides): confirming it stamps the session.
		const issued = await env.auth.stepUp.request(user);
		const code = 'code' in issued ? issued.code : undefined;
		expect(code).toBeString();
		await env.auth.stepUp.confirm(
			new Request('http://yoga.test/', {
				headers: { authorization: `Bearer ${token}` },
			}),
			issued.challenge,
			code as string,
		);

		const approved = await ask(env.yoga, approve, token, { id });
		expect(approved.body.errors).toBeUndefined();
	});

	it("refuses another viewer's request as NOT_FOUND, and keeps it", async () => {
		const env = await graphqlSetup({ ownsRequest: () => false });
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { status, body } = await ask(env.yoga, approve, token, { id });
		expect(status).toBe(404);
		expect(codes(body)).toEqual(['NOT_FOUND']);
		expect(await env.oauth.request(id)).not.toBeNull();
	});

	it('keeps BAD_USER_INPUT for a refused scope under Yoga default masking', async () => {
		const env = await graphqlSetup({}, { defaultMasking: true });
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { status, body } = await ask(env.yoga, approve, token, {
			id,
			scopes: ['admin'],
		});
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
		expect(body.errors?.[0]?.message).not.toBe('Unexpected error.');
		expect(body.errors?.[0]?.message).toContain('scope');
	});

	it('answers BAD_USER_INPUT for a scope that was not asked for', async () => {
		const env = await graphqlSetup();
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { status, body } = await ask(env.yoga, approve, token, {
			id,
			scopes: ['admin'],
		});
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
	});

	it('answers NOT_FOUND for a request already decided', async () => {
		const env = await graphqlSetup();
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		await ask(env.yoga, approve, token, { id });
		const again = await ask(env.yoga, approve, token, { id });
		expect(codes(again.body)).toEqual(['NOT_FOUND']);
	});
});

describe('denyOAuthRequest', () => {
	it('answers where to redirect with access_denied, and opens no grant', async () => {
		const env = await graphqlSetup();
		const { token, user } = await signedIn(env);
		const id = await pendingRequest(env);

		const { body } = await ask(env.yoga, deny, token, { id });

		const decision = body.data?.['denyOAuthRequest'] as {
			redirectTo: string;
			grantId: null;
		};
		expect(new URL(decision.redirectTo).searchParams.get('error')).toBe(
			'access_denied',
		);
		expect(decision.grantId).toBeNull();
		expect(await env.store.listUserGrants(user.id)).toEqual([]);
	});

	it("refuses an anonymous request, and another viewer's request", async () => {
		const env = await graphqlSetup({ ownsRequest: () => false });
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		expect(codes((await ask(env.yoga, deny, undefined, { id })).body)).toEqual([
			'UNAUTHENTICATED',
		]);
		expect(codes((await ask(env.yoga, deny, token, { id })).body)).toEqual([
			'NOT_FOUND',
		]);
		expect(await env.oauth.request(id)).not.toBeNull();
	});
});
