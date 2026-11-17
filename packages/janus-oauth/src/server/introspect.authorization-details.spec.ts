import { describe, expect, it } from 'bun:test';
import { bearer, otherResource, resource, tokenRequest } from '../../test/flow';
import {
	account,
	consented,
	detailsSetup,
	payment,
	wire,
} from './authorization-details.fixtures';

async function issued(options: { scope?: string | undefined } = {}) {
	const env = await detailsSetup(
		{},
		options.scope === undefined ? [] : ['read'],
	);
	const { code, grantId } = await consented(env, {
		details: [payment, account],
		scope: options.scope,
	});
	const answer = await env.oauth.exchange(tokenRequest(code));
	return { ...env, grantId, answer };
}

describe('introspection with authorization details (RFC 9396 §9.2)', () => {
	it('answers the details the token holds', async () => {
		const env = await issued({ scope: 'read' });
		expect(
			await env.oauth.introspect({ token: env.answer.access_token }),
		).toMatchObject({
			active: true,
			scope: 'read',
			authorization_details: [payment, account],
		});
	});

	it('answers the narrowed details of a narrowed token', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [payment, account] });
		const answer = await env.oauth.exchange(
			tokenRequest(code, { authorization_details: wire(account) }),
		);
		expect(
			await env.oauth.introspect({ token: answer.access_token }),
		).toMatchObject({ authorization_details: [account] });
	});

	it('answers inactive, with no details, to a resource the token was not issued for', async () => {
		const env = await issued({ scope: 'read' });
		expect(
			await env.oauth.introspect(
				{ token: env.answer.access_token },
				{ resources: [otherResource] },
			),
		).toEqual({ active: false });
	});

	it('leaves the key out for a token with none', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [] });
		const answer = await env.oauth.exchange(tokenRequest(code));
		expect(
			await env.oauth.introspect({ token: answer.access_token }),
		).not.toHaveProperty('authorization_details');
	});

	it('answers only the details the grant still allows, and stays active on details alone', async () => {
		const env = await issued();
		const grant = await env.store.findGrant(env.grantId);
		if (grant === null) throw new Error('no grant');
		await env.store.upsertGrant({ ...grant, authorizationDetails: [account] });
		expect(
			await env.oauth.introspect({ token: env.answer.access_token }),
		).toMatchObject({
			active: true,
			scope: '',
			authorization_details: [account],
		});
	});

	it('is inactive once the grant withdrew every detail and the token has no scope', async () => {
		const env = await issued();
		const grant = await env.store.findGrant(env.grantId);
		if (grant === null) throw new Error('no grant');
		const { authorizationDetails: _gone, ...without } = grant;
		await env.store.upsertGrant(without);
		expect(
			await env.oauth.introspect({ token: env.answer.access_token }),
		).toEqual({ active: false });
	});

	it('gives the resource the details at authenticate', async () => {
		const env = await issued({ scope: 'read' });
		const principal = await env.oauth.authenticate(
			bearer(env.answer.access_token),
			{ resource },
		);
		expect(principal?.authorizationDetails).toEqual([payment, account]);
	});
});
