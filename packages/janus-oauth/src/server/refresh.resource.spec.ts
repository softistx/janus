/** Which `resource` a refresh accepts: the held one, or the held one with a query added. */

import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import {
	ada,
	bearer,
	clientId,
	codeOf,
	otherResource,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
	withRefresh,
} from '../../test/flow';
import { issueJwt, jwtSetup } from '../jwt/jwt.fixtures';
import { hashOAuthSecret } from '../secrets';
import { opened, refreshRequest } from './refresh.fixtures';

const differs = {
	code: 'invalid_target',
	message: 'resource differs from the one the token was issued for',
};

/** A refresh of `token` asking for `asked`. */
const asking = (token: string, asked: string) =>
	refreshRequest(token, { resource: asked });

describe('a resource that only adds a query to the held one', () => {
	it.each([
		`${resource}?item=1`,
		`${resource}?`,
		`${resource}?item=1&other=2`,
		`${resource}?next=https://evil.test/a?b`,
		`${resource}?a[]=1&b={x}|y&c=%2F%c3%A9`,
	])('%s rotates once, for the held resource', async (asked) => {
		const { oauth, store, first, grantId } = await opened();
		let rotations = 0;
		const rotate = store.rotateRefreshToken.bind(store);
		store.rotateRefreshToken = (...args) => {
			rotations += 1;
			return rotate(...args);
		};

		const answer = withRefresh(
			await oauth.exchange(asking(first.refresh_token, asked)),
		);

		expect(rotations).toBe(1);
		for (const record of [
			await store.findAccessToken(hashOAuthSecret(answer.access_token)),
			await store.findRefreshToken(hashOAuthSecret(answer.refresh_token)),
			await store.findGrant(grantId),
		]) {
			expect(record?.resource).toBe(resource);
		}
		expect(
			await oauth.authenticate(bearer(answer.access_token), { resource }),
		).toMatchObject({ clientId });
		expect(
			await oauth.authenticate(bearer(answer.access_token), {
				resource: otherResource,
			}),
		).toBeNull();
	});

	it("a JWT access token's audience is the held resource", async () => {
		const env = await jwtSetup();
		const { tokens } = await issueJwt(env);

		const answer = await env.oauth.exchange(
			asking(tokens.refresh_token, `${resource}?item=1`),
		);

		expect(decodeJwt(answer.access_token).aud).toBe(resource);
	});
});

describe('any other resource stays invalid_target and spends nothing', () => {
	it.each([
		'https://evil.example.test/mcp?x',
		'http://api.example.test/mcp?x',
		'https://api.example.test:8443/mcp?x',
		'https://api.example.test:443/mcp?x',
		'https://API.example.test/mcp?x',
		'https://api.example.test/mcp/admin?x',
		'https://api.example.test/mcp2?x',
		'https://api.example.test/mcp/?x',
		'https://api.example.test/a/../mcp?x',
		'https://api.example.test/?x',
		'https://api.example.test@evil.example.test/mcp?x',
		`${otherResource}?x`,
		`${resource}#f`,
		`${resource}?x#f`,
		`${resource}?#`,
		`${resource}%3Fx`,
		'https://api.example.test/MCP?x',
		` ${resource}?x`,
		'?x',
		`${resource}?%zz`,
		`${resource}?%4`,
		`${resource}?a=1%`,
		`${resource}?a b`,
		`${resource}?a\nb`,
		`${resource}?x\n`,
		`${resource}?é`,
		`${resource}?"x"`,
		`${resource}?<x>`,
		`${resource}?\u007f`,
	])('%s', async (asked) => {
		const { oauth, first } = await opened();

		expect(
			await refused(oauth.exchange(asking(first.refresh_token, asked))),
		).toMatchObject(differs);

		await oauth.exchange(refreshRequest(first.refresh_token));
	});

	it.each([
		`${resource}?tenant=2`,
		`${resource}?tenant=1&x=2`,
		`${resource}?tenant=1?x`,
		`${resource}?`,
		resource,
	])('a held resource with a query, asked with %s', async (asked) => {
		const held = `${resource}?tenant=1`;
		const env = setup({ resources: { [held]: { scopes: ['read', 'write'] } } });
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query({ resource: held }));
		const approved = await env.oauth.approve(user, requestId);
		const first = withRefresh(
			await env.oauth.exchangeCode(
				tokenRequest(codeOf(approved.redirectTo), { resource: held }),
			),
		);

		expect(
			await refused(env.oauth.exchange(asking(first.refresh_token, asked))),
		).toMatchObject(differs);

		await env.oauth.exchange(asking(first.refresh_token, held));
	});

	it('a resource the server lists on its own, though it only adds a query', async () => {
		const listed = `${resource}?tenant=2`;
		const { oauth, store, first } = await opened({
			resources: {
				[resource]: { scopes: ['read', 'write'] },
				[listed]: { scopes: ['read', 'write'] },
			},
		});

		expect(
			await refused(oauth.exchange(asking(first.refresh_token, listed))),
		).toMatchObject(differs);

		expect(
			await store.findRefreshToken(hashOAuthSecret(first.refresh_token)),
		).toMatchObject({ rotatedAt: null, revokedAt: null });
		await oauth.exchange(refreshRequest(first.refresh_token));
	});

	it('a repeated resource parameter, each tolerated alone', async () => {
		const { oauth, first } = await opened();
		const params = new URLSearchParams(
			refreshRequest(first.refresh_token) as Record<string, string>,
		);
		params.append('resource', `${resource}?a`);
		params.append('resource', `${resource}?b`);

		expect(await refused(oauth.exchange(params))).toMatchObject({
			code: 'invalid_target',
			message: 'resource is repeated',
		});

		await oauth.exchange(refreshRequest(first.refresh_token));
	});
});

describe('a tolerated resource changes no other refusal', () => {
	it("another client's refresh token is refused", async () => {
		const { oauth, store, first } = await opened();
		const client = await store.findClient(clientId);
		if (client === null) throw new Error('the spec client is missing');
		await store.upsertClient({ ...client, id: 'client-2' });

		expect(
			await refused(
				oauth.exchange(
					refreshRequest(first.refresh_token, {
						client_id: 'client-2',
						resource: `${resource}?x`,
					}),
				),
			),
		).toMatchObject({
			code: 'invalid_grant',
			message: 'the refresh token was issued to another client',
		});

		await oauth.exchange(refreshRequest(first.refresh_token));
	});

	it('a replayed refresh token is still reuse: the grant is revoked', async () => {
		const { oauth, store, first, grantId } = await opened();
		const request = asking(first.refresh_token, `${resource}?x`);
		await oauth.exchange(request);

		expect(await refused(oauth.exchange(request))).toMatchObject({
			code: 'invalid_grant',
			message: 'the refresh token was already used; the grant is revoked',
		});
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
	});
});
