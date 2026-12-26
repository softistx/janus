import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	query,
	refreshOf,
	refused,
	setup,
	tokenRequest,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { dpopOf, dpopSetup, holder } from './dpop/endpoint-proof.fixtures';
import type { OAuthEvent } from './events';

const refresh = (
	token: string,
	extra: Readonly<Record<string, string>> = {},
) => ({
	grant_type: 'refresh_token',
	refresh_token: token,
	client_id: clientId,
	...extra,
});

/** A refresh token rotated once: `spent`, and the successor that stands. */
async function rotated() {
	const seen: OAuthEvent[] = [];
	const env = setup({ events: (event) => void seen.push(event) });
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const approved = await env.oauth.approve(user, requestId);
	const spent = refreshOf(
		await env.oauth.exchangeCode(tokenRequest(codeOf(approved.redirectTo))),
	);
	const successor = refreshOf(
		await env.oauth.exchangeRefreshToken(refresh(spent)),
	);
	const reuses = () =>
		seen.filter((event) => event.type === 'oauth.refresh.reused');
	const standing = async () =>
		(await env.store.findGrant(approved.grantId))?.revokedAt === null;
	return { ...env, user, spent, successor, reuses, standing };
}

describe('replaying a rotated refresh token', () => {
	it('revokes the grant with one event, and none on a further replay', async () => {
		const env = await rotated();

		for (let replay = 0; replay < 2; replay += 1) {
			expect(
				await refused(env.oauth.exchangeRefreshToken(refresh(env.spent))),
			).toMatchObject({ code: 'invalid_grant' });
		}

		expect(await env.standing()).toBe(false);
		expect(env.reuses()).toHaveLength(1);
		expect(
			await refused(env.oauth.exchangeRefreshToken(refresh(env.successor))),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it('revokes even when a later check would refuse the request', async () => {
		const env = await rotated();

		expect(
			await refused(
				env.oauth.exchangeRefreshToken(
					refresh(env.spent, { scope: 'not-granted' }),
				),
			),
		).toMatchObject({ code: 'invalid_grant' });

		expect(await env.standing()).toBe(false);
		expect(env.reuses()).toHaveLength(1);
	});

	it('spends nothing for another client or another resource', async () => {
		const env = await rotated();
		const client = await env.store.findClient(clientId);
		if (client === null) throw new Error('the spec client is missing');
		await env.store.upsertClient({ ...client, id: 'client-2' });

		expect(
			await refused(
				env.oauth.exchangeRefreshToken(
					refresh(env.spent, { client_id: 'client-2' }),
				),
			),
		).toMatchObject({ code: 'invalid_grant' });
		expect(
			await refused(
				env.oauth.exchangeRefreshToken(
					refresh(env.spent, { resource: 'https://api.example.test/other' }),
				),
			),
		).toMatchObject({ code: 'invalid_target' });

		expect(await env.standing()).toBe(true);
		expect(env.reuses()).toHaveLength(0);
	});

	it('spends nothing without the DPoP key the token is bound to', async () => {
		const seen: OAuthEvent[] = [];
		const env = await dpopSetup({ events: (event) => void seen.push(event) });
		const proved = async () => dpopOf(await env.key.sign());
		const spent = refreshOf(
			await env.oauth.exchange(
				tokenRequest(await env.newCode()),
				null,
				await proved(),
			),
		);
		await env.oauth.exchange(refresh(spent), null, await proved());
		const other = await holder(env.clock.now());

		expect(
			await refused(
				env.oauth.exchange(refresh(spent), null, dpopOf(await other.sign())),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
		expect(
			await refused(env.oauth.exchange(refresh(spent), null, dpopOf(null))),
		).toMatchObject({ code: 'invalid_grant' });

		const record = await env.store.findRefreshToken(hashOAuthSecret(spent));
		expect(record?.revokedAt).toBeNull();
		expect(seen.filter((e) => e.type === 'oauth.refresh.reused')).toEqual([]);
	});
});
