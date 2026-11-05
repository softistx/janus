import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mintId } from '@softistx/janus';
import type {
	OAuthAccessTokenRecord,
	OAuthRefreshTokenRecord,
} from '@softistx/janus-oauth';
import { startMongo, type TestServer } from '../test/server';
import { createMongoOAuth, syncMongoOAuth } from './index';

/**
 * Many callers rotate one refresh token at once: each loses the write
 * conflict but one, and a loser must settle on `reused`, never surface the
 * conflict as a store failure. The conformance case does it with 8 callers
 * and failed now and then in CI; this one asks for more, for several rounds.
 */
const CALLERS = 32;
const ROUNDS = 6;
const T0 = Date.UTC(2026, 0, 1);
const HOUR = 3_600_000;

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

function records(grantId: string, userId: string, name: string) {
	const common = {
		grantId,
		userId,
		clientId: 'client-1',
		resource: 'https://api.example.test',
		scopes: ['read'],
		createdAt: new Date(T0),
	};
	const access: OAuthAccessTokenRecord = {
		...common,
		tokenHash: `access-${name}`,
		expiresAt: new Date(T0 + HOUR),
		revokedAt: null,
	};
	const refresh: OAuthRefreshTokenRecord = {
		...common,
		tokenHash: `refresh-${name}`,
		expiresAt: new Date(T0 + 30 * 24 * HOUR),
		absoluteExpiresAt: new Date(T0 + 90 * 24 * HOUR),
		rotatedAt: null,
		revokedAt: null,
	};
	return { access, refresh };
}

describe('rotateRefreshToken under contention', () => {
	it(`settles ${CALLERS} concurrent callers on one rotated and the rest reused, ${ROUNDS} rounds`, async () => {
		const db = server.client.db('rotationStress');
		await syncMongoOAuth(db);
		const store = createMongoOAuth(db);
		for (let round = 0; round < ROUNDS; round += 1) {
			const grantId = mintId(T0);
			const userId = mintId(T0);
			const current = records(grantId, userId, `current-${round}`).refresh;
			await store.insertRefreshToken(current);
			const pairs = Array.from({ length: CALLERS }, (_, i) =>
				records(grantId, userId, `${round}-${i}`),
			);
			const answers = await Promise.allSettled(
				pairs.map((pair) =>
					store.rotateRefreshToken(
						current.tokenHash,
						{ accessToken: pair.access, refreshToken: pair.refresh },
						new Date(T0 + 1_000),
					),
				),
			);
			const failures = answers.filter((one) => one.status === 'rejected');
			expect(failures.map((one) => String(one.reason))).toEqual([]);
			const statuses = answers.map((one) =>
				one.status === 'fulfilled' ? one.value.status : 'failed',
			);
			expect(statuses.filter((s) => s === 'rotated')).toHaveLength(1);
			expect(statuses.filter((s) => s === 'reused')).toHaveLength(CALLERS - 1);
		}
	}, 120_000);

	it('rides out six transient conflicts in a row, within a bounded wait', async () => {
		const db = server.client.db('rotationTransient');
		await syncMongoOAuth(db);
		const store = createMongoOAuth(db);
		const grantId = mintId(T0);
		const userId = mintId(T0);
		const current = records(grantId, userId, 'current').refresh;
		await store.insertRefreshToken(current);
		const pair = records(grantId, userId, 'next');
		// The server itself answers the claim with a labelled write conflict.
		await server.client.db('admin').command({
			configureFailPoint: 'failCommand',
			mode: { times: 6 },
			data: {
				failCommands: ['findAndModify'],
				errorCode: 112,
				errorLabels: ['TransientTransactionError'],
			},
		});
		const started = performance.now();
		try {
			const answer = await store.rotateRefreshToken(
				current.tokenHash,
				{ accessToken: pair.access, refreshToken: pair.refresh },
				new Date(T0 + 1_000),
			);
			expect(answer.status).toBe('rotated');
		} finally {
			await server.client
				.db('admin')
				.command({ configureFailPoint: 'failCommand', mode: 'off' });
		}
		expect(performance.now() - started).toBeLessThan(2_000);
	}, 30_000);
});
