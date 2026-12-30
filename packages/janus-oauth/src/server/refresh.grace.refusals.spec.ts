import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	otherResource,
	query,
	refreshOf,
	refused,
	setup,
	tokenRequest,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { dpopOf, dpopSetup, holder } from './dpop/endpoint-proof.fixtures';
import type { OAuthEvent } from './events';
import { refreshRequest } from './refresh.fixtures';
import {
	GRACE,
	graceOpened,
	graceRotated,
	insertions,
} from './refresh.grace.fixtures';

type Env = Awaited<ReturnType<typeof graceRotated>>;

const refusedGrant = (env: Env, token = env.spent) =>
	refused(env.refresh(token));

describe('a reuse inside refreshReuseGrace is still refused', () => {
	it('for another client or another resource, spending and revoking nothing', async () => {
		const env = await graceRotated();
		const client = await env.store.findClient(clientId);
		if (client === null) throw new Error('the spec client is missing');
		await env.store.upsertClient({ ...client, id: 'client-2' });
		const made = insertions(env);

		expect(
			await refused(env.refresh(env.spent, { client_id: 'client-2' })),
		).toMatchObject({ code: 'invalid_grant' });
		expect(
			await refused(env.refresh(env.spent, { resource: otherResource })),
		).toMatchObject({ code: 'invalid_target' });

		expect(made).toEqual([]);
		expect(await env.standing()).toBe(true);
		expect(env.reuses()).toEqual([]);
	});

	it('for a wider scope than the token carries', async () => {
		const env = setup({ lifetimes: { refreshReuseGrace: '5s' } });
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query({ scope: 'read' }));
		const approved = await env.oauth.approve(user, requestId);
		const spent = refreshOf(
			await env.oauth.exchangeCode(tokenRequest(codeOf(approved.redirectTo))),
		);
		await env.oauth.exchange(refreshRequest(spent));

		expect(
			await refused(
				env.oauth.exchange(refreshRequest(spent, { scope: 'read write' })),
			),
		).toMatchObject({ code: 'invalid_scope' });
		expect((await env.store.findGrant(approved.grantId))?.revokedAt).toBeNull();
	});

	it('without the DPoP key the token is bound to', async () => {
		const seen: OAuthEvent[] = [];
		const env = await dpopSetup({
			lifetimes: { refreshReuseGrace: '5s' },
			events: (event) => void seen.push(event),
		});
		const proved = async () => dpopOf(await env.key.sign());
		const spent = refreshOf(
			await env.oauth.exchange(
				tokenRequest(await env.newCode()),
				null,
				await proved(),
			),
		);
		await env.oauth.exchange(refreshRequest(spent), null, await proved());
		const other = await holder(env.clock.now());

		expect(
			await refused(
				env.oauth.exchange(
					refreshRequest(spent),
					null,
					dpopOf(await other.sign()),
				),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
		expect(
			await refused(
				env.oauth.exchange(refreshRequest(spent), null, dpopOf(null)),
			),
		).toMatchObject({ code: 'invalid_grant' });
		expect(seen.filter((e) => e.type === 'oauth.refresh.reused')).toEqual([]);

		// The right key is tolerated, and the new refresh token stays bound to it.
		const again = refreshOf(
			await env.oauth.exchange(refreshRequest(spent), null, await proved()),
		);
		expect(
			(await env.store.findRefreshToken(hashOAuthSecret(again)))?.jkt,
		).toBe(env.key.jkt);
	});

	it('once the user revoked the grant', async () => {
		const env = await graceRotated();
		expect(await env.oauth.grants.revoke(env.user, env.grantId)).toBe(true);
		const made = insertions(env);

		expect(await refusedGrant(env)).toMatchObject({ code: 'invalid_grant' });

		expect(made).toEqual([]);
		expect(await env.works(env.winner)).toBe(false);
	});

	it('once the user is deactivated', async () => {
		const env = await graceRotated();
		await env.auth.setActive(env.user, false);
		const made = insertions(env);

		expect(await refusedGrant(env)).toMatchObject({ code: 'invalid_grant' });

		expect(made).toEqual([]);
		expect(await env.works(env.winner)).toBe(false);
	});

	it('once the session ended, telling of it without revoking the grant', async () => {
		const seen: OAuthEvent[] = [];
		const env = setup({
			lifetimes: { refreshReuseGrace: '5s' },
			events: (event) => void seen.push(event),
		});
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query());
		const approved = await env.oauth.approve(user, requestId, { sid: 'sid-1' });
		const spent = refreshOf(
			await env.oauth.exchangeCode(tokenRequest(codeOf(approved.redirectTo))),
		);
		await env.oauth.exchange(refreshRequest(spent));
		await env.oauth.revokeSession('sid-1');

		expect(
			await refused(env.oauth.exchange(refreshRequest(spent))),
		).toMatchObject({ code: 'invalid_grant' });

		expect(
			seen.filter((e) => e.type === 'oauth.refresh.reused').map((e) => e.data),
		).toEqual([{ grantId: approved.grantId, sessionEnded: true }]);
		expect((await env.store.findGrant(approved.grantId))?.revokedAt).toBeNull();
	});

	it('once the token itself expired: it then counts as a reuse like without the option', async () => {
		const env = await graceOpened({
			refreshToken: '1h',
			refreshTokenMax: '10h',
		});
		env.clock.advance(3_600_000 - 1_000);
		await env.refresh(env.first.refresh_token);
		env.clock.advance(1_000);
		const made = insertions(env);

		expect(await refused(env.refresh(env.first.refresh_token))).toMatchObject({
			code: 'invalid_grant',
		});

		expect(made).toEqual([]);
		expect(await env.standing()).toBe(false);
	});

	it('never past the absolute cap', async () => {
		const env = await graceOpened({
			refreshToken: '1h',
			refreshTokenMax: '1h',
		});
		env.clock.advance(3_600_000 - GRACE + 1_000);
		await env.refresh(env.first.refresh_token);
		const again = await env.refresh(env.first.refresh_token);
		const [first, stored] = await Promise.all(
			[env.first.refresh_token, again.refresh_token].map((token) =>
				env.store.findRefreshToken(hashOAuthSecret(token)),
			),
		);
		expect(stored?.expiresAt).toEqual(first?.absoluteExpiresAt as Date);
		env.clock.advance(GRACE - 1_000);
		const made = insertions(env);

		expect(await refused(env.refresh(env.first.refresh_token))).toMatchObject({
			code: 'invalid_grant',
		});
		expect(made).toEqual([]);
	});
});
