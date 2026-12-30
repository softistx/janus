import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startMongo, type TestServer } from '../test/server';
import { setup } from '../test/undo-server';

/**
 * `lifetimes.refreshReuseGrace` over real transactions: the callers that lose
 * the rotation are answered `reused` and tolerated, and each pair stored works.
 */
const CALLERS = 8;

/** The uses of one spent token a grace tolerates, as the server's limit says. */
const LIMIT = 20;

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

async function signedIn(name: string) {
	const env = await setup(server, name, { refreshReuseGrace: '5s' });
	const client = await env.store.findClient('client-1');
	if (client === null) throw new Error('the spec client is missing');
	await env.store.upsertClient({
		...client,
		grantTypes: ['authorization_code', 'refresh_token'],
	});
	const { code, grantId } = await env.consent('read');
	const first = await env.exchange(code);
	const spent = first.refresh_token;
	if (spent === undefined) throw new Error('expected a refresh_token');
	const standing = async () =>
		(await env.store.findGrant(grantId))?.revokedAt === null;
	return { ...env, grantId, spent, standing };
}

describe('concurrent refreshes within refreshReuseGrace', () => {
	it(`gives ${CALLERS} callers a working pair each, then revokes them all on a later reuse`, async () => {
		const env = await signedIn('refreshGrace');

		const answers = await Promise.all(
			Array.from({ length: CALLERS }, () => env.refresh(env.spent)),
		);

		expect(await env.standing()).toBe(true);
		expect(new Set(answers.map((a) => a.refresh_token)).size).toBe(CALLERS);
		for (const answer of answers) {
			expect(await env.active(answer.access_token)).toBe(true);
		}
		expect(
			env.events.filter(
				(e) =>
					e.type === 'oauth.refresh.reused' && e.data['tolerated'] === true,
			),
		).toHaveLength(CALLERS - 1);

		env.tick();
		await expect(env.refresh(env.spent)).rejects.toMatchObject({
			code: 'invalid_grant',
		});
		expect(await env.standing()).toBe(false);
		for (const answer of answers) {
			expect(await env.active(answer.access_token)).toBe(false);
		}
	}, 60_000);

	it(`tolerates exactly ${LIMIT} of ${LIMIT * 2} concurrent uses, then revokes the grant`, async () => {
		const env = await signedIn('refreshGraceLimit');
		const winner = await env.refresh(env.spent);
		let claims = 0;
		const claim = env.store.claimRefreshReuse;
		if (claim === undefined) throw new Error('expected claimRefreshReuse');
		env.store.claimRefreshReuse = async (tokenHash, limit) => {
			const claimed = await claim(tokenHash, limit);
			claims += claimed ? 1 : 0;
			return claimed;
		};

		const answers = await Promise.allSettled(
			Array.from({ length: LIMIT * 2 }, () => env.refresh(env.spent)),
		);

		expect(claims).toBe(LIMIT);
		expect(await env.standing()).toBe(false);
		expect(await env.active(winner.access_token)).toBe(false);
		for (const answer of answers) {
			if (answer.status === 'rejected') continue;
			expect(await env.active(answer.value.access_token)).toBe(false);
		}
	}, 60_000);
});
