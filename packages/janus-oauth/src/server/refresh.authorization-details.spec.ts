import { describe, expect, it } from 'bun:test';
import { refreshOf, refused, tokenRequest } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import {
	account,
	consented,
	detailsSetup,
	payment,
	refund,
	wire,
} from './authorization-details.fixtures';
import { opened as openedPlain, refreshRequest } from './refresh.fixtures';

/** A signed-in grant holding `payment` and `account`, and the first token pair. */
async function opened() {
	const env = await detailsSetup();
	const { code, grantId } = await consented(env, {
		details: [payment, account],
		scope: 'read write',
	});
	const first = await env.oauth.exchange(tokenRequest(code));
	return { ...env, grantId, first };
}

const asked = (token: string, details: string) =>
	refreshRequest(token, { authorization_details: details });

describe('the refresh grant with authorization details (RFC 9396 §6.2)', () => {
	it('keeps every detail when none is asked', async () => {
		const { oauth, first } = await opened();
		const answer = await oauth.exchange(refreshRequest(refreshOf(first)));
		expect(answer.authorization_details).toEqual([payment, account]);
	});

	it('narrows the access token to a subset and the rotation copies the whole set', async () => {
		const { oauth, store, first } = await opened();
		const answer = await oauth.exchange(
			asked(refreshOf(first), wire({ ...account })),
		);
		expect(answer.authorization_details).toEqual([account]);
		const access = await store.findAccessToken(
			hashOAuthSecret(answer.access_token),
		);
		expect(access?.authorizationDetails).toEqual([account]);
		const refresh = await store.findRefreshToken(
			hashOAuthSecret(refreshOf(answer)),
		);
		expect(refresh?.authorizationDetails).toEqual([payment, account]);
		const wide = await oauth.exchange(refreshRequest(refreshOf(answer)));
		expect(wide.authorization_details).toEqual([payment, account]);
	});

	it('compares canonically: a reordered copy is the detail held', async () => {
		const { oauth, first } = await opened();
		const answer = await oauth.exchange(
			asked(
				refreshOf(first),
				'[{"currency":"EUR","amount":12.5,"type":"payment"}]',
			),
		);
		expect(answer.authorization_details).toEqual([payment]);
	});

	it('refuses a widening, and the refresh token stays usable', async () => {
		const { oauth, first } = await opened();
		for (const other of [refund, { ...payment, amount: 99999 }]) {
			expect(
				await refused(
					oauth.exchange(asked(refreshOf(first), wire(payment, other))),
				),
			).toMatchObject({
				code: 'invalid_authorization_details',
				message:
					'authorization_details must be a subset of what the refresh token carries',
			});
		}
		const answer = await oauth.exchange(refreshRequest(refreshOf(first)));
		expect(answer.authorization_details).toEqual([payment, account]);
	});

	it('refuses a malformed parameter without spending the refresh token', async () => {
		const { oauth, first } = await opened();
		for (const bad of [
			'not json',
			'[]',
			'[1]',
			wire({ type: 'unknown' }),
			wire({ type: 'payment', amount: -1, currency: 'EUR' }),
		]) {
			expect(
				await refused(oauth.exchange(asked(refreshOf(first), bad))),
			).toMatchObject({ code: 'invalid_authorization_details' });
		}
		expect(
			(await oauth.exchange(refreshRequest(refreshOf(first))))
				.authorization_details,
		).toEqual([payment, account]);
	});

	it('refuses a parameter on a server where no resource declares a type, and the token stays usable', async () => {
		const { oauth, first } = await openedPlain();
		expect(
			await refused(oauth.exchange(asked(first.refresh_token, wire(payment)))),
		).toMatchObject({
			code: 'invalid_request',
			message: 'authorization_details is not supported by this server',
		});
		expect(
			await oauth.exchange(refreshRequest(first.refresh_token)),
		).toHaveProperty('access_token');
	});

	it('narrows scope and details independently, and the rotation keeps both whole', async () => {
		const { oauth, store, first } = await opened();
		const answer = await oauth.exchange(
			refreshRequest(refreshOf(first), {
				scope: 'read',
				authorization_details: wire({ ...account }),
			}),
		);
		expect(answer.scope).toBe('read');
		expect(answer.authorization_details).toEqual([account]);
		const refresh = await store.findRefreshToken(
			hashOAuthSecret(refreshOf(answer)),
		);
		expect(refresh?.scopes).toEqual(['read', 'write']);
		expect(refresh?.authorizationDetails).toEqual([payment, account]);
	});

	it('never echoes a detail in a refusal', async () => {
		const { oauth, first } = await opened();
		const error = await refused(
			oauth.exchange(
				asked(refreshOf(first), wire({ ...account, secret: 'IBAN-123' })),
			),
		);
		expect(String((error as Error).message)).not.toContain('IBAN-123');
	});

	it('refuses a parameter on a token that holds none', async () => {
		const env = await detailsSetup();
		const { code } = await consented(env, { details: [] });
		const first = await env.oauth.exchange(tokenRequest(code));
		expect(
			await refused(env.oauth.exchange(asked(refreshOf(first), wire(payment)))),
		).toMatchObject({ code: 'invalid_authorization_details' });
	});
});

describe('the refresh grant after a re-consent', () => {
	it('drops a detail the grant no longer allows, and refuses asking for it', async () => {
		const { oauth, store, grantId, first } = await opened();
		const grant = await store.findGrant(grantId);
		if (grant === null) throw new Error('no grant');
		await store.upsertGrant({ ...grant, authorizationDetails: [account] });
		expect(
			await refused(oauth.exchange(asked(refreshOf(first), wire(payment)))),
		).toMatchObject({ code: 'invalid_authorization_details' });
		const answer = await oauth.exchange(refreshRequest(refreshOf(first)));
		expect(answer.authorization_details).toEqual([account]);
		const refresh = await store.findRefreshToken(
			hashOAuthSecret(refreshOf(answer)),
		);
		expect(refresh?.authorizationDetails).toEqual([account]);
	});

	it('is invalid_grant when no scope and no detail is left', async () => {
		const { oauth, store, grantId, first } = await opened();
		const grant = await store.findGrant(grantId);
		if (grant === null) throw new Error('no grant');
		const { authorizationDetails: _gone, ...without } = grant;
		await store.upsertGrant({ ...without, scopes: [] });
		expect(
			await refused(oauth.exchange(refreshRequest(refreshOf(first)))),
		).toMatchObject({ code: 'invalid_grant' });
	});
});
