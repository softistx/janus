import { describe, expect, it } from 'bun:test';
import {
	ada,
	bearer,
	codeOf,
	otherResource,
	query,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';

async function issued(bound?: { type: string; id: string }) {
	const env = setup();
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo, grantId } = await env.oauth.approve(user, requestId, {
		scopes: ['read'],
		...(bound === undefined ? {} : { bound }),
	});
	const { access_token: token } = await env.oauth.exchangeCode(
		tokenRequest(codeOf(redirectTo)),
	);
	return { ...env, user, grantId, token };
}

describe('authenticate', () => {
	it('answers user, client, grant and scopes for a valid token on its resource', async () => {
		const { oauth, token, user, grantId } = await issued();
		expect(await oauth.authenticate(bearer(token), { resource })).toEqual({
			userId: user.id,
			clientId: 'client-1',
			clientName: 'Example client',
			grantId,
			scopes: ['read'],
			authorizationDetails: [],
			bound: null,
			jkt: null,
		});
	});

	it("answers the grant's bound object", async () => {
		const { oauth, token } = await issued({ type: 'workspace', id: 'w-1' });
		expect(
			(await oauth.authenticate(bearer(token), { resource }))?.bound,
		).toEqual({ type: 'workspace', id: 'w-1' });
	});

	it('answers a null client name once the client is gone', async () => {
		const { oauth, token, store } = await issued();
		await store.deleteClient('client-1');
		expect(
			(await oauth.authenticate(bearer(token), { resource }))?.clientName,
		).toBeNull();
	});

	it('takes Headers too', async () => {
		const { oauth, token } = await issued();
		const headers = new Headers({ authorization: `bearer ${token}` });
		expect(await oauth.authenticate(headers, { resource })).not.toBeNull();
	});

	it('is audience-bound: the same token on another resource is anonymous', async () => {
		const { oauth, token } = await issued();
		expect(
			await oauth.authenticate(bearer(token), { resource: otherResource }),
		).toBeNull();
	});

	it('refuses a resource the server does not serve, as a wiring mistake', async () => {
		const { oauth, token } = await issued();
		await expect(
			oauth.authenticate(bearer(token), {
				resource: 'https://nowhere.example.test',
			}),
		).rejects.toThrow(TypeError);
	});

	it('is anonymous without a bearer, with another scheme, or with an unknown token', async () => {
		const { oauth } = await issued();
		expect(await oauth.authenticate(new Headers(), { resource })).toBeNull();
		expect(
			await oauth.authenticate(new Headers({ authorization: 'Basic abc' }), {
				resource,
			}),
		).toBeNull();
		expect(
			await oauth.authenticate(bearer('unknown'), { resource }),
		).toBeNull();
	});

	it('lapses at the access token lifetime', async () => {
		const { oauth, token, clock } = await issued();
		clock.advance(3_600_000 - 1);
		expect(
			await oauth.authenticate(bearer(token), { resource }),
		).not.toBeNull();
		clock.advance(1);
		expect(await oauth.authenticate(bearer(token), { resource })).toBeNull();
	});

	it('stops when the grant is revoked', async () => {
		const { oauth, token, store, grantId, clock } = await issued();
		await store.revokeGrant(grantId, clock.now());
		expect(await oauth.authenticate(bearer(token), { resource })).toBeNull();
	});

	it('stops when the user is deactivated or gone', async () => {
		const { oauth, token, auth, user } = await issued();
		await auth.setActive(user, false);
		expect(await oauth.authenticate(bearer(token), { resource })).toBeNull();
	});

	it('rejects, not anonymous, when the store is down', async () => {
		const { oauth, token, store } = await issued();
		store.findAccessToken = async () => {
			throw new Error('down');
		};
		await expect(
			oauth.authenticate(bearer(token), { resource }),
		).rejects.toThrow('down');
	});

	it('is anonymous when the grant no longer shares any scope of the token', async () => {
		const { oauth, store, grantId, token } = await issued();
		const grant = await store.findGrant(grantId);
		await store.upsertGrant({
			...(grant as NonNullable<typeof grant>),
			scopes: ['write'],
		});
		expect(await oauth.authenticate(bearer(token), { resource })).toBeNull();
	});
});
