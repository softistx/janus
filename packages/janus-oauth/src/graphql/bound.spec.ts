import { describe, expect, it } from 'bun:test';
import { otherResource, query } from '../../test/flow';
import {
	ask,
	codes,
	graphqlSetup,
	pendingRequest,
	signedIn,
} from './graphql.fixtures';

const approve = `mutation ($id: ID!, $bound: OAuthBoundInput) {
	approveOAuthRequest(id: $id, bound: $bound) { redirectTo grantId }
}`;
const apps = `query ($bound: OAuthBoundInput) {
	connectedApps(bound: $bound) { id resource bound { type id } }
}`;

const W1 = { type: 'workspace', id: 'w-1' };
const W2 = { type: 'workspace', id: 'w-2' };

/** Members of w-1 only. */
const memberOfW1 = {
	allowed: (_viewer: unknown, bound: { type: string; id: string }) =>
		bound.type === 'workspace' && bound.id === 'w-1',
};

describe('approveOAuthRequest(bound:)', () => {
	it('binds the grant to an object the viewer may use', async () => {
		const seen: unknown[] = [];
		const env = await graphqlSetup({
			bound: {
				allowed: (viewer, bound) => {
					seen.push([viewer.id, bound]);
					return true;
				},
			},
		});
		const { token, user } = await signedIn(env);
		const id = await pendingRequest(env);
		const { body } = await ask(env.yoga, approve, token, { id, bound: W1 });
		const decision = body.data?.['approveOAuthRequest'] as { grantId: string };
		const { grantId } = decision;
		expect((await env.store.findGrant(grantId))?.bound).toEqual(W1);
		expect(seen).toEqual([[user.id, W1]]);
	});

	it('refuses an object the viewer may not use with FORBIDDEN, and keeps the request', async () => {
		const env = await graphqlSetup({ bound: memberOfW1 });
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { body } = await ask(env.yoga, approve, token, { id, bound: W2 });
		expect(codes(body)).toEqual(['FORBIDDEN']);
		expect(await env.oauth.request(id)).not.toBeNull();
	});

	it('refuses a bound with BAD_USER_INPUT when the resolvers take none', async () => {
		const env = await graphqlSetup();
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { body } = await ask(env.yoga, approve, token, { id, bound: W1 });
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
		expect(await env.oauth.request(id)).not.toBeNull();
	});

	it('refuses a bound of the wrong shape with BAD_USER_INPUT', async () => {
		const env = await graphqlSetup({ bound: { allowed: () => true } });
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { body } = await ask(env.yoga, approve, token, {
			id,
			bound: { type: '', id: 'w-1' },
		});
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
	});

	it('with required, refuses an approval naming no object with BAD_USER_INPUT', async () => {
		const env = await graphqlSetup({
			bound: { ...memberOfW1, required: true },
		});
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const refused = await ask(env.yoga, approve, token, { id });
		expect(codes(refused.body)).toEqual(['BAD_USER_INPUT']);
		const done = await ask(env.yoga, approve, token, { id, bound: W1 });
		expect(done.body.errors).toBeUndefined();
	});

	it('without bound, approves as before', async () => {
		const env = await graphqlSetup({ bound: memberOfW1 });
		const { token } = await signedIn(env);
		const id = await pendingRequest(env);
		const { body } = await ask(env.yoga, approve, token, { id });
		const decision = body.data?.['approveOAuthRequest'] as { grantId: string };
		const { grantId } = decision;
		expect((await env.store.findGrant(grantId))?.bound).toBeUndefined();
	});
});

describe('connectedApps(bound:)', () => {
	it('answers each application bound object, and keeps those bound to the object asked', async () => {
		const env = await graphqlSetup({ bound: { allowed: () => true } });
		const { token } = await signedIn(env);
		await ask(env.yoga, approve, token, {
			id: await pendingRequest(env),
			bound: W1,
		});
		const other = (
			await env.oauth.authorize(
				query({ resource: otherResource, scope: 'read' }),
			)
		).requestId;
		await ask(env.yoga, approve, token, { id: other });

		const all = await ask(env.yoga, apps, token);
		const listed = all.body.data?.['connectedApps'] as {
			resource: string;
			bound: unknown;
		}[];
		expect(listed.map((app) => app.bound).sort()).toEqual([W1, null].sort());
		const bound = await ask(env.yoga, apps, token, { bound: W1 });
		expect(bound.body.data?.['connectedApps']).toMatchObject([{ bound: W1 }]);
		const none = await ask(env.yoga, apps, token, { bound: W2 });
		expect(none.body.data?.['connectedApps']).toEqual([]);
	});
});
