import { describe, expect, it } from 'bun:test';
import { refreshOf, refused, withRefresh } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { opened, refreshRequest } from './refresh.fixtures';
import { GRACE, graceOpened, graceRotated } from './refresh.grace.fixtures';
import { before } from './revoke-session.fixtures';

const ALREADY_USED = {
	code: 'invalid_grant',
	message: 'the refresh token was already used; the grant is revoked',
};

describe('refreshReuseGrace', () => {
	it('is off by default: of two concurrent refreshes one revokes the grant', async () => {
		const { oauth, store, grantId, first } = await opened();

		const results = await Promise.allSettled([
			oauth.exchange(refreshRequest(first.refresh_token)),
			oauth.exchange(refreshRequest(first.refresh_token)),
		]);

		expect(results.map((r) => r.status).sort()).toEqual([
			'fulfilled',
			'rejected',
		]);
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
	});

	for (const count of [2, 8]) {
		it(`gives ${count} concurrent refreshes a working pair each and keeps the grant`, async () => {
			const env = await graceOpened();

			const answers = await Promise.all(
				Array.from({ length: count }, () =>
					env.refresh(env.first.refresh_token),
				),
			);

			expect(await env.standing()).toBe(true);
			expect(new Set(answers.map((a) => a.refresh_token)).size).toBe(count);
			for (const answer of answers) {
				expect(await env.works(answer)).toBe(true);
				await env.refresh(answer.refresh_token);
			}
			expect(env.reuses().map((e) => e.data)).toEqual(
				Array.from({ length: count - 1 }, () => ({
					grantId: env.grantId,
					tolerated: true,
				})),
			);
		});
	}

	it('answers a sequential reuse inside the window, once reported per use', async () => {
		const env = await graceRotated();
		expect(env.reuses()).toEqual([]);

		env.clock.advance(1_000);
		const again = await env.refresh(env.spent);
		env.clock.advance(1_000);
		const third = await env.refresh(env.spent);

		expect(await env.works(env.winner)).toBe(true);
		expect(await env.works(again)).toBe(true);
		expect(await env.works(third)).toBe(true);
		expect(env.reuses().map((e) => e.data)).toEqual([
			{ grantId: env.grantId, tolerated: true },
			{ grantId: env.grantId, tolerated: true },
		]);
	});

	it('holds at the exact edge, and 1 ms later revokes every pair, the tolerated ones too', async () => {
		const env = await graceRotated();
		env.clock.advance(GRACE);
		const tolerated = await env.refresh(env.spent);
		env.clock.advance(1);

		expect(await refused(env.refresh(env.spent))).toMatchObject(ALREADY_USED);

		expect(await env.standing()).toBe(false);
		for (const answer of [env.winner, tolerated]) {
			expect(await env.works(answer)).toBe(false);
			expect(await refused(env.refresh(answer.refresh_token))).toMatchObject({
				code: 'invalid_grant',
			});
		}
		expect(env.reuses().at(-1)?.data).toEqual({ grantId: env.grantId });
	});

	it('never moves the window: a tolerated use does not restart it', async () => {
		const env = await graceRotated();
		env.clock.advance(GRACE - 1_000);
		await env.refresh(env.spent);
		env.clock.advance(1_001);

		expect(await refused(env.refresh(env.spent))).toMatchObject(ALREADY_USED);
		expect(await env.standing()).toBe(false);
	});

	it('counts a rotation stamped slightly ahead by another clock as inside, one further ahead as outside', async () => {
		const env = await graceRotated();
		env.clock.advance(-GRACE);
		await env.refresh(env.spent);
		expect(await env.standing()).toBe(true);

		env.clock.advance(-1);
		expect(await refused(env.refresh(env.spent))).toMatchObject(ALREADY_USED);
	});

	it('lets a tolerated pair rotate normally, and detects a later reuse of it', async () => {
		const env = await graceRotated();
		const tolerated = await env.refresh(env.spent);
		env.clock.advance(60_000);
		const next = await env.refresh(tolerated.refresh_token);
		env.clock.advance(GRACE + 1);

		expect(await refused(env.refresh(tolerated.refresh_token))).toMatchObject(
			ALREADY_USED,
		);
		expect(await env.works(next)).toBe(false);
		expect(await env.standing()).toBe(false);
	});

	it('still revokes for a grandparent past the window', async () => {
		const env = await graceRotated();
		env.clock.advance(GRACE + 1);
		await env.refresh(env.successor);

		expect(await refused(env.refresh(env.spent))).toMatchObject(ALREADY_USED);
		expect(await env.standing()).toBe(false);
	});

	it('tolerates the request that lost the race to another one', async () => {
		const env = await graceOpened();
		let winner: string | undefined;
		before(env, 'rotateRefreshToken', async () => {
			winner = refreshOf(await env.refresh(env.first.refresh_token));
		});

		const loser = withRefresh(
			await env.oauth.exchange(refreshRequest(env.first.refresh_token)),
		);

		expect(winner).not.toBe(loser.refresh_token);
		expect(await env.works(loser)).toBe(true);
		expect(env.reuses().map((e) => e.data)).toEqual([
			{ grantId: env.grantId, tolerated: true },
		]);
	});

	it('measures a lost race on the clock of the write, not of the read', async () => {
		const env = await graceOpened();
		before(env, 'rotateRefreshToken', async () => {
			await env.refresh(env.first.refresh_token);
			env.clock.advance(GRACE + 1);
		});

		expect(await refused(env.refresh(env.first.refresh_token))).toMatchObject(
			ALREADY_USED,
		);
		expect(await env.standing()).toBe(false);
	});

	it('keeps the scopes and the absolute cap of the presented token', async () => {
		const env = await graceRotated();
		env.clock.advance(1_000);
		const again = await env.refresh(env.spent, { scope: 'read' });

		const [spent, stored] = await Promise.all(
			[env.spent, again.refresh_token].map((token) =>
				env.store.findRefreshToken(hashOAuthSecret(token)),
			),
		);
		expect(again.scope).toBe('read');
		expect(stored?.scopes).toEqual(['read', 'write']);
		expect(stored?.grantId).toBe(env.grantId);
		expect(stored?.absoluteExpiresAt).toEqual(spent?.absoluteExpiresAt as Date);
	});
});
