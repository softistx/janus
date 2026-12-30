import { describe, expect, it } from 'bun:test';
import {
	ada,
	codeOf,
	query,
	refreshOf,
	refused,
	setup,
	tokenRequest,
} from '../../test/flow';
import { refreshRequest } from './refresh.fixtures';
import { graceRotated, insertions } from './refresh.grace.fixtures';
import { before } from './revoke-session.fixtures';

describe('a revocation between a tolerated reuse and its write', () => {
	for (const write of ['insertAccessToken', 'insertRefreshToken'] as const) {
		it(`when the grant is revoked just before ${write}: nothing usable is left`, async () => {
			const env = await graceRotated();
			const made = insertions(env);
			before(env, write, () =>
				env.store.revokeGrant(env.grantId, env.clock.now()),
			);

			expect(await refused(env.refresh(env.spent))).toMatchObject({
				code: 'invalid_grant',
				message: 'the grant was revoked',
			});

			expect(made.length).toBeGreaterThan(0);
			for (const hash of made) {
				const access = await env.store.findAccessToken(hash);
				const refresh = await env.store.findRefreshToken(hash);
				expect((access ?? refresh)?.revokedAt).not.toBeNull();
			}
			expect(env.reuses()).toEqual([]);
		});
	}

	it('when the session ends between the check and the write', async () => {
		const env = setup({ lifetimes: { refreshReuseGrace: '5s' } });
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query());
		const approved = await env.oauth.approve(user, requestId, { sid: 'sid-1' });
		const spent = refreshOf(
			await env.oauth.exchangeCode(tokenRequest(codeOf(approved.redirectTo))),
		);
		await env.oauth.exchange(refreshRequest(spent));
		const made: string[] = [];
		const insert = env.store.insertRefreshToken;
		env.store.insertRefreshToken = async (record) => {
			made.push(record.tokenHash);
			await env.oauth.revokeSession('sid-1');
			return insert.call(env.store, record);
		};

		expect(
			await refused(env.oauth.exchange(refreshRequest(spent))),
		).toMatchObject({
			code: 'invalid_grant',
			message: 'the session was ended',
		});
		const stored = await env.store.findRefreshToken(made[0] ?? '');
		expect(stored === null || stored.revokedAt !== null).toBe(true);
	});
});
