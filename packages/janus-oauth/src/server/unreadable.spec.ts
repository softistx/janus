import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup } from '../../test/device';
import {
	ada,
	bearer,
	clientId,
	codeOf,
	query,
	refreshOf,
	refused,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import type { OAuthGrantRecord, OAuthStore } from '../store/types';

/**
 * A store that answers a standing grant marked `detailsUnreadable` to a read
 * that did not ask for it: nothing may be used or widened from such an answer.
 */
function markEveryRead(store: OAuthStore): void {
	const findGrant = store.findGrant.bind(store);
	const findUserGrant = store.findUserGrant.bind(store);
	const marked = (grant: OAuthGrantRecord | null) => {
		if (grant === null || grant.revokedAt !== null) return grant;
		const { authorizationDetails: _, ...rest } = grant;
		return { ...rest, detailsUnreadable: true as const };
	};
	store.findGrant = async (...args) => marked(await findGrant(...args));
	store.findUserGrant = async (...args) => marked(await findUserGrant(...args));
}

const failed = { name: 'StoreFailure' };

async function consented() {
	const env = setup();
	await env.ready;
	const user = await env.auth.create(ada);
	const approve = async () => {
		const { requestId } = await env.oauth.authorize(query());
		return env.oauth.approve(user, requestId);
	};
	const first = await approve();
	return { ...env, approve, code: codeOf(first.redirectTo) };
}

describe('a store that marks a standing grant unreadable', () => {
	it('issues no token from it', async () => {
		const env = await consented();
		markEveryRead(env.store);

		expect(
			await refused(env.oauth.exchangeCode(tokenRequest(env.code))),
		).toMatchObject(failed);
	});

	it('refreshes nothing and answers no token from it', async () => {
		const env = await consented();
		const tokens = await env.oauth.exchangeCode(tokenRequest(env.code));
		markEveryRead(env.store);

		expect(
			await refused(
				env.oauth.exchangeRefreshToken({
					grant_type: 'refresh_token',
					refresh_token: refreshOf(tokens),
					client_id: clientId,
				}),
			),
		).toMatchObject(failed);
		expect(
			await refused(
				env.oauth.authenticate(bearer(tokens.access_token), { resource }),
			),
		).toMatchObject(failed);
	});

	it('takes no consent over it', async () => {
		const env = await consented();
		markEveryRead(env.store);

		expect(await refused(env.approve())).toMatchObject(failed);
	});

	it('takes no device approval over it', async () => {
		const env = await deviceSetup();
		const approve = async () => {
			const started = await env.oauth.authorizeDevice(deviceParams());
			return env.oauth.approveDevice(env.user, started.user_code, {});
		};
		await approve();
		markEveryRead(env.store);

		expect(await refused(approve())).toMatchObject(failed);
	});
});
