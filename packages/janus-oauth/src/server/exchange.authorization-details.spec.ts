import { describe, expect, it } from 'bun:test';
import { refused, setup, tokenRequest } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import {
	account,
	consented,
	detailsSetup,
	payment,
	refund,
	wire,
} from './authorization-details.fixtures';

const asked = (code: string, details: string) =>
	tokenRequest(code, { authorization_details: details });

describe('the code grant with authorization details (RFC 9396 §6.1, §7)', () => {
	it('answers the details the code holds, and stores them on both tokens', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [payment, account] });
		const answer = await env.oauth.exchange(tokenRequest(code));
		expect(answer.authorization_details).toEqual([payment, account]);
		const access = await env.store.findAccessToken(
			hashOAuthSecret(answer.access_token),
		);
		expect(access?.authorizationDetails).toEqual([payment, account]);
		const refresh = await env.store.findRefreshToken(
			hashOAuthSecret(answer.refresh_token ?? ''),
		);
		expect(refresh?.authorizationDetails).toEqual([payment, account]);
	});

	it('leaves the key out, never null or [], when there are none', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [] });
		expect(await env.oauth.exchange(tokenRequest(code))).not.toHaveProperty(
			'authorization_details',
		);
	});

	it('narrows the access token to a subset and leaves the refresh token whole', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [payment, account] });
		const answer = await env.oauth.exchange(
			asked(code, wire({ identifier: 'acc-1', type: 'account' })),
		);
		expect(answer.authorization_details).toEqual([account]);
		const access = await env.store.findAccessToken(
			hashOAuthSecret(answer.access_token),
		);
		expect(access?.authorizationDetails).toEqual([account]);
		const refresh = await env.store.findRefreshToken(
			hashOAuthSecret(answer.refresh_token ?? ''),
		);
		expect(refresh?.authorizationDetails).toEqual([payment, account]);
	});

	it('exchanges a code that holds details and no scope', async () => {
		const env = await detailsSetup({}, []);
		const { code } = await consented(env, {
			details: [payment],
			scope: undefined,
		});
		const answer = await env.oauth.exchange(tokenRequest(code));
		expect(answer).toMatchObject({
			scope: '',
			authorization_details: [payment],
		});
	});

	it('refuses a detail the code does not hold, and the code is spent', async () => {
		for (const other of [account, refund, { ...payment, amount: 99999 }]) {
			const env = await detailsSetup();
			const { code } = await consented(env, { details: [payment] });
			expect(
				await refused(env.oauth.exchange(asked(code, wire(other)))),
			).toMatchObject({
				code: 'invalid_authorization_details',
				message:
					'authorization_details must be a subset of what the code carries',
			});
			const again = await refused(env.oauth.exchange(tokenRequest(code)));
			expect(again).toMatchObject({
				code: 'invalid_grant',
				message: 'the code was already used',
			});
		}
	});

	it('refuses a malformed parameter before the code is consumed', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [payment] });
		for (const bad of ['not json', '[]', '{"type":"payment"}', '[1]']) {
			expect(await refused(env.oauth.exchange(asked(code, bad)))).toMatchObject(
				{ code: 'invalid_authorization_details' },
			);
		}
		const answer = await env.oauth.exchange(tokenRequest(code));
		expect(answer.authorization_details).toEqual([payment]);
	});

	it('refuses a parameter on a code that holds none', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [] });
		expect(
			await refused(env.oauth.exchange(asked(code, wire(payment)))),
		).toMatchObject({ code: 'invalid_authorization_details' });
	});

	it('refuses a parameter on a server where no resource declares a type', async () => {
		const env = setup();
		await env.ready;
		expect(
			await refused(env.oauth.exchange(asked('x', wire(payment)))),
		).toMatchObject({
			code: 'invalid_request',
			message: 'authorization_details is not supported by this server',
		});
	});

	it('never echoes a detail in a refusal', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [payment] });
		const error = await refused(
			env.oauth.exchange(asked(code, wire({ ...account, secret: 'IBAN-123' }))),
		);
		expect(String((error as Error).message)).not.toContain('IBAN-123');
	});

	it('compares canonically: a reordered copy is the detail held', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [payment, account] });
		const answer = await env.oauth.exchange(
			asked(code, '[{"currency":"EUR","amount":12.5,"type":"payment"}]'),
		);
		expect(answer.authorization_details).toEqual([payment]);
	});
});

describe('the code grant when the grant no longer allows the details', () => {
	it('drops the details the grant withdrew, keeping the scopes', async () => {
		const env = await detailsSetup();
		const { code, grantId } = await consented(env, { details: [payment] });
		const grant = await env.store.findGrant(grantId);
		if (grant === null) throw new Error('no grant');
		const { authorizationDetails: _gone, ...without } = grant;
		await env.store.upsertGrant(without);
		const answer = await env.oauth.exchange(tokenRequest(code));
		expect(answer).not.toHaveProperty('authorization_details');
		expect(answer.scope).toBe('read');
	});

	it('is invalid_grant when no scope and no detail is left', async () => {
		const env = await detailsSetup({}, []);
		const { code, grantId } = await consented(env, {
			details: [payment],
			scope: undefined,
		});
		const grant = await env.store.findGrant(grantId);
		if (grant === null) throw new Error('no grant');
		const { authorizationDetails: _gone, ...without } = grant;
		await env.store.upsertGrant(without);
		expect(await refused(env.oauth.exchange(tokenRequest(code)))).toMatchObject(
			{
				code: 'invalid_grant',
				message:
					'the grant no longer allows any scope or authorization detail of this code',
			},
		);
	});
});
