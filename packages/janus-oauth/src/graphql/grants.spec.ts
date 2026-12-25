import { describe, expect, it } from 'bun:test';
import {
	ask,
	codes,
	type Env,
	graphqlSetup,
	pendingRequest,
	signedIn,
} from './graphql.fixtures';

const apps = `{ connectedApps { id resource createdAt updatedAt client { id name } scopes { name label } } }`;
const revoke = 'mutation ($id: ID!) { revokeConnectedApp(id: $id) }';

async function allowed(env: Env, user: { id: string }, scopes = ['read']) {
	const id = await pendingRequest(env);
	return (await env.oauth.approve(user, id, { scopes })).grantId;
}

describe('connectedApps', () => {
	it("lists the viewer's own grants only, with labels", async () => {
		const env = await graphqlSetup({ scopeLabels: { read: 'Read' } });
		const ada = await signedIn(env);
		const eve = await signedIn(env, 'eve@example.test');
		const mine = await allowed(env, ada.user);
		await allowed(env, eve.user);

		const { body } = await ask(env.yoga, apps, ada.token);

		expect(body.data?.['connectedApps']).toEqual([
			{
				id: mine,
				resource: 'https://api.example.test/mcp',
				createdAt: env.clock.now().toISOString(),
				updatedAt: env.clock.now().toISOString(),
				client: { id: 'client-1', name: 'Example client' },
				scopes: [{ name: 'read', label: 'Read' }],
			},
		]);
	});

	it('refuses an anonymous request with UNAUTHENTICATED', async () => {
		const env = await graphqlSetup();
		const { status, body } = await ask(env.yoga, apps);
		expect(status).toBe(401);
		expect(codes(body)).toEqual(['UNAUTHENTICATED']);
	});
});

describe('revokeConnectedApp', () => {
	it("revokes the viewer's own grant, which then leaves the list", async () => {
		const env = await graphqlSetup();
		const ada = await signedIn(env);
		const id = await allowed(env, ada.user);

		const { body } = await ask(env.yoga, revoke, ada.token, { id });

		expect(body.data).toEqual({ revokeConnectedApp: true });
		expect((await env.store.findGrant(id))?.revokedAt).not.toBeNull();
		expect(
			(await ask(env.yoga, apps, ada.token)).body.data?.['connectedApps'],
		).toEqual([]);
	});

	it("answers NOT_FOUND for another account's grant, and leaves it standing", async () => {
		const env = await graphqlSetup();
		const ada = await signedIn(env);
		const eve = await signedIn(env, 'eve@example.test');
		const theirs = await allowed(env, eve.user);

		const { status, body } = await ask(env.yoga, revoke, ada.token, {
			id: theirs,
		});

		expect(status).toBe(404);
		expect(codes(body)).toEqual(['NOT_FOUND']);
		expect((await env.store.findGrant(theirs))?.revokedAt).toBeNull();
	});

	it('answers NOT_FOUND for an unknown grant and UNAUTHENTICATED when anonymous', async () => {
		const env = await graphqlSetup();
		const ada = await signedIn(env);
		expect(
			codes((await ask(env.yoga, revoke, ada.token, { id: 'nope' })).body),
		).toEqual(['NOT_FOUND']);
		expect(
			codes((await ask(env.yoga, revoke, undefined, { id: 'nope' })).body),
		).toEqual(['UNAUTHENTICATED']);
	});
});

describe('connectedApps over a grant the store cannot read', () => {
	const marked = '{ connectedApps { authorizationDetails detailsUnreadable } }';

	it('says so, and only for that grant', async () => {
		const env = await graphqlSetup();
		const ada = await signedIn(env);
		await allowed(env, ada.user);

		expect(
			(await ask(env.yoga, marked, ada.token)).body.data?.['connectedApps'],
		).toEqual([{ authorizationDetails: null, detailsUnreadable: false }]);

		const { listUserGrants } = env.store;
		env.store.listUserGrants = async (userId, options) =>
			(await listUserGrants.call(env.store, userId, options)).map((grant) => ({
				...grant,
				detailsUnreadable: true,
			}));

		expect(
			(await ask(env.yoga, marked, ada.token)).body.data?.['connectedApps'],
		).toEqual([{ authorizationDetails: null, detailsUnreadable: true }]);
	});
});
