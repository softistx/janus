import { describe, expect, it } from 'bun:test';
import {
	ask,
	codes,
	type Env,
	graphqlSetup,
	pendingRequest,
	signedIn,
} from './graphql.fixtures';

const list =
	'query ($userId: ID!) { adminConnectedApps(userId: $userId) { id client { id } } }';
const revoke =
	'mutation ($userId: ID!, $id: ID!) { adminRevokeConnectedApp(userId: $userId, id: $id) }';

async function allowed(env: Env, user: { id: string }) {
	const id = await pendingRequest(env);
	return (await env.oauth.approve(user, id)).grantId;
}

/** `staffId` holds the permission, as the app's `can()` would answer. */
async function adminSetup(extra: { adminFreshWithin?: '5m' | '1h' } = {}) {
	const checked: { viewer: string; target: string }[] = [];
	let staffId = '';
	const env = await graphqlSetup({
		...extra,
		admin: (viewer, target) => {
			checked.push({ viewer: viewer.id, target: target.userId });
			return viewer.id === staffId;
		},
	});
	const staff = await signedIn(env, 'staff@example.test');
	staffId = staff.user.id;
	const member = await signedIn(env, 'member@example.test');
	return { env, staff, member, checked };
}

describe('the admin variant', () => {
	it("lists and revokes another account's grants for a holder of the permission", async () => {
		const { env, staff, member, checked } = await adminSetup();
		const grantId = await allowed(env, member.user);

		const listed = await ask(env.yoga, list, staff.token, {
			userId: member.user.id,
		});
		expect(listed.body.data?.['adminConnectedApps']).toEqual([
			{ id: grantId, client: { id: 'client-1' } },
		]);
		const revoked = await ask(env.yoga, revoke, staff.token, {
			userId: member.user.id,
			id: grantId,
		});
		expect(revoked.body.data).toEqual({ adminRevokeConnectedApp: true });
		expect((await env.store.findGrant(grantId))?.revokedAt).not.toBeNull();
		expect(checked).toEqual([
			{ viewer: staff.user.id, target: member.user.id },
			{ viewer: staff.user.id, target: member.user.id },
		]);
	});

	it('refuses a viewer without the permission with FORBIDDEN, and revokes nothing', async () => {
		const { env, member } = await adminSetup();
		const grantId = await allowed(env, member.user);

		const listed = await ask(env.yoga, list, member.token, {
			userId: member.user.id,
		});
		const revoked = await ask(env.yoga, revoke, member.token, {
			userId: member.user.id,
			id: grantId,
		});

		expect(listed.status).toBe(403);
		expect(codes(listed.body)).toEqual(['FORBIDDEN']);
		expect(codes(revoked.body)).toEqual(['FORBIDDEN']);
		expect((await env.store.findGrant(grantId))?.revokedAt).toBeNull();
	});

	it('refuses an anonymous request with UNAUTHENTICATED', async () => {
		const { env, member } = await adminSetup();
		const { status, body } = await ask(env.yoga, list, undefined, {
			userId: member.user.id,
		});
		expect(status).toBe(401);
		expect(codes(body)).toEqual(['UNAUTHENTICATED']);
	});

	it("answers NOT_FOUND for a grant that is not that account's", async () => {
		const { env, staff, member } = await adminSetup();
		const other = await signedIn(env, 'other@example.test');
		const theirs = await allowed(env, other.user);
		const { body } = await ask(env.yoga, revoke, staff.token, {
			userId: member.user.id,
			id: theirs,
		});
		expect(codes(body)).toEqual(['NOT_FOUND']);
		expect((await env.store.findGrant(theirs))?.revokedAt).toBeNull();
	});

	it('asks for a step-up on the admin revoke when the session is older than adminFreshWithin', async () => {
		const { env, staff, member } = await adminSetup({ adminFreshWithin: '5m' });
		const grantId = await allowed(env, member.user);
		env.clock.advance(6 * 60_000);

		const refused = await ask(env.yoga, revoke, staff.token, {
			userId: member.user.id,
			id: grantId,
		});
		expect(refused.status).toBe(403);
		expect(codes(refused.body)).toEqual(['STEP_UP_REQUIRED']);
		expect((await env.store.findGrant(grantId))?.revokedAt).toBeNull();

		// The read-only list stays open to a stale session.
		const listed = await ask(env.yoga, list, staff.token, {
			userId: member.user.id,
		});
		expect(listed.body.errors).toBeUndefined();
	});

	it('revokes with a fresh session when adminFreshWithin is set', async () => {
		const { env, staff, member } = await adminSetup({ adminFreshWithin: '5m' });
		const grantId = await allowed(env, member.user);
		env.clock.advance(4 * 60_000);
		const { body } = await ask(env.yoga, revoke, staff.token, {
			userId: member.user.id,
			id: grantId,
		});
		expect(body.data).toEqual({ adminRevokeConnectedApp: true });
	});

	it('answers FORBIDDEN, not STEP_UP_REQUIRED, to a viewer without the permission', async () => {
		const { env, member } = await adminSetup({ adminFreshWithin: '5m' });
		const grantId = await allowed(env, member.user);
		env.clock.advance(6 * 60_000);
		const { body } = await ask(env.yoga, revoke, member.token, {
			userId: member.user.id,
			id: grantId,
		});
		expect(codes(body)).toEqual(['FORBIDDEN']);
	});

	it('does not ask for a fresh session unless adminFreshWithin is set', async () => {
		const { env, staff, member } = await adminSetup();
		const grantId = await allowed(env, member.user);
		env.clock.advance(2 * 60 * 60_000);
		const { body } = await ask(env.yoga, revoke, staff.token, {
			userId: member.user.id,
			id: grantId,
		});
		expect(body.data).toEqual({ adminRevokeConnectedApp: true });
	});

	it('is absent unless admin is given: the resolvers carry no admin field', async () => {
		const { oauthResolvers } = await import('./resolvers');
		const env = await graphqlSetup();
		const resolvers = oauthResolvers({ oauth: env.oauth });
		expect(Object.keys(resolvers.Query)).toEqual([
			'oauthRequest',
			'connectedApps',
			'oauthDeviceRequest',
		]);
		expect(Object.keys(resolvers.Mutation)).not.toContain(
			'adminRevokeConnectedApp',
		);
	});
});
