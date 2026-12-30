import { describe, expect, it } from 'bun:test';
import { refreshOf, refused, setup } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { opened } from './refresh.fixtures';
import {
	graceOpened,
	graceRotated,
	insertions,
} from './refresh.grace.fixtures';

/** The most uses of one spent refresh token the grace tolerates. */
const LIMIT = 20;

type Env = Awaited<ReturnType<typeof graceOpened>>;
type Pair = Awaited<ReturnType<Env['refresh']>>;

const plainReuse = {
	code: 'invalid_grant',
	message: 'the refresh token was already used; the grant is revoked',
};

/** Nothing of these pairs opens anything, and every refresh token is revoked. */
async function expectAllRevoked(env: Env, pairs: readonly Pair[]) {
	expect(await env.standing()).toBe(false);
	for (const pair of pairs) {
		expect(await env.works(pair)).toBe(false);
		const stored = await env.store.findRefreshToken(
			hashOAuthSecret(refreshOf(pair)),
		);
		expect(stored?.revokedAt).not.toBeNull();
	}
}

/** Counts the claims the store grants from now on. */
function granted({ store }: Env) {
	const claims = { count: 0 };
	const claim = store.claimRefreshReuse;
	if (claim === undefined) throw new Error('the store has no claim');
	store.claimRefreshReuse = async (tokenHash, limit) => {
		const claimed = await claim.call(store, tokenHash, limit);
		if (claimed) claims.count += 1;
		return claimed;
	};
	return claims;
}

describe('the bound on the tolerated uses of one spent token', () => {
	it(`tolerates ${LIMIT} uses, and the next one revokes every chain`, async () => {
		const env = await graceRotated();
		const pairs = [env.winner];
		for (let use = 0; use < LIMIT; use++) {
			pairs.push(await env.refresh(env.spent));
		}
		for (const pair of pairs) expect(await env.works(pair)).toBe(true);
		expect(await env.standing()).toBe(true);
		const made = insertions(env);

		expect(await refused(env.refresh(env.spent))).toMatchObject(plainReuse);

		// The refused use stored nothing.
		expect(made).toEqual([]);
		await expectAllRevoked(env, pairs);
		const reuses = env.reuses();
		expect(reuses).toHaveLength(LIMIT + 1);
		expect(reuses.filter((e) => e.data['tolerated'] === true)).toHaveLength(
			LIMIT,
		);
		expect(reuses.at(-1)?.data).toEqual({ grantId: env.grantId });
	});

	for (const [name, rotated] of [
		['after the rotation', true],
		['with the rotation itself', false],
	] as const) {
		it(`claims ${LIMIT} of 40 uses made at once ${name}, and leaves nothing standing`, async () => {
			const env = rotated ? await graceRotated() : await graceOpened();
			const claims = granted(env);
			const made = insertions(env);

			const settled = await Promise.allSettled(
				Array.from({ length: 40 }, () => env.refresh(env.first.refresh_token)),
			);

			expect(claims.count).toBe(LIMIT);
			// Two records a claimed use: a refused one stores nothing.
			expect(made).toHaveLength(LIMIT * 2);
			const answered = settled.flatMap((one) =>
				one.status === 'fulfilled' ? [one.value] : [],
			);
			await expectAllRevoked(env, answered);
		});
	}
});

describe('the store the grace needs', () => {
	const refusal = new TypeError(
		'createOAuthServer: lifetimes.refreshReuseGrace needs a store with claimRefreshReuse()',
	);

	it('refuses at wiring a store without claimRefreshReuse', () => {
		const { claimRefreshReuse: _, ...without } = setup().store;

		expect(() =>
			setup({ store: without, lifetimes: { refreshReuseGrace: '5s' } }),
		).toThrow(refusal);
	});

	it('takes such a store while the grace is off', () => {
		const { claimRefreshReuse: _, ...without } = setup().store;

		expect(() => setup({ store: without })).not.toThrow();
		expect(() =>
			setup({ store: without, lifetimes: { refreshReuseGrace: 0 } }),
		).not.toThrow();
	});

	it('never calls claimRefreshReuse while the grace is off', async () => {
		const env = await opened();
		const calls: string[] = [];
		env.store.claimRefreshReuse = async (tokenHash) => {
			calls.push(tokenHash);
			return true;
		};
		const request = {
			grant_type: 'refresh_token',
			refresh_token: env.first.refresh_token,
			client_id: 'client-1',
		};

		await env.oauth.exchange(request);
		expect(await refused(env.oauth.exchange(request))).toMatchObject(
			plainReuse,
		);

		expect(calls).toEqual([]);
	});
});
