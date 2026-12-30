/**
 * A confidential client that requires DPoP, served by two instances of one back
 * end (a rolling deploy): one refresh token, two DPoP keys.
 */

import { describe, expect, it } from 'bun:test';
import {
	confidentialSecret,
	refreshOf,
	refused,
	resource,
	tokenRequest,
	withRefresh,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import {
	confidentialId,
	dpopOf,
	dpopSetup,
	type Holder,
	holder,
} from './dpop/endpoint-proof.fixtures';
import { proofFor, resourceRequest } from './dpop/resource.fixtures';
import type { OAuthEvent } from './events';
import { refreshRequest } from './refresh.fixtures';
import { GRACE, insertions } from './refresh.grace.fixtures';

const credentials = {
	clientId: confidentialId,
	clientSecret: confidentialSecret,
};

async function twoInstances() {
	const seen: OAuthEvent[] = [];
	const env = await dpopSetup({
		lifetimes: { refreshReuseGrace: '5s' },
		events: (event) => void seen.push(event),
	});
	const client = await env.store.findClient(confidentialId);
	if (client === null) throw new Error('the spec client is missing');
	await env.store.upsertClient({ ...client, dpopBoundAccessTokens: true });
	const first = env.key;
	const second = await holder(env.clock.now());
	const code = await env.newCode({ client_id: confidentialId });
	const issued = withRefresh(
		await env.oauth.exchange(
			tokenRequest(code, { client_id: confidentialId }),
			credentials,
			dpopOf(await first.sign()),
		),
	);
	const spent = issued.refresh_token;
	const grantId =
		(await env.store.findRefreshToken(hashOAuthSecret(spent)))?.grantId ?? '';
	/** A refresh by one instance: its own key, or `null` for no proof. */
	const refresh = async (
		token: string,
		key: Holder | null,
		secret = confidentialSecret,
	) =>
		withRefresh(
			await env.oauth.exchange(
				refreshRequest(token, { client_id: confidentialId }),
				{ ...credentials, clientSecret: secret },
				key === null ? dpopOf(null) : dpopOf(await key.sign()),
			),
		);
	const standing = async () =>
		(await env.store.findGrant(grantId))?.revokedAt === null;
	const reuses = () =>
		seen
			.filter((event) => event.type === 'oauth.refresh.reused')
			.map((event) => event.data);
	return { ...env, first, second, spent, grantId, refresh, standing, reuses };
}

type Env = Awaited<ReturnType<typeof twoInstances>>;
type Answer = Awaited<ReturnType<Env['refresh']>>;

/** Holds the first two reads of a refresh token until both have happened: neither sees the other's rotation. */
function bothReadFirst(env: Env): void {
	const find = env.store.findRefreshToken.bind(env.store);
	const both = Promise.withResolvers<void>();
	let reads = 0;
	env.store.findRefreshToken = async (hash) => {
		reads += 1;
		if (reads > 2) return find(hash);
		const record = await find(hash);
		if (reads === 2) both.resolve();
		await both.promise;
		return record;
	};
}

/** The pair is `key`'s: its access token opens the resource with that key only, its refresh token is unbound. */
async function expectPairOf(
	env: Env,
	answer: Answer,
	key: Holder,
	other: Holder,
): Promise<void> {
	const token = answer.access_token;
	const opens = async (proving: Holder) =>
		env.oauth.authenticate(
			resourceRequest('DPoP', token, [await proofFor(proving, token)]),
			{ resource },
		);
	expect(answer.token_type).toBe('DPoP');
	expect((await env.store.findAccessToken(hashOAuthSecret(token)))?.jkt).toBe(
		key.jkt,
	);
	expect(await opens(key)).not.toBeNull();
	expect(await opens(other)).toBeNull();
	expect(
		await env.store.findRefreshToken(hashOAuthSecret(refreshOf(answer))),
	).not.toHaveProperty('jkt');
}

/** Both pairs work, and each new refresh token is taken from either instance. */
async function expectBothServed(env: Env, one: Answer, two: Answer) {
	await expectPairOf(env, one, env.first, env.second);
	await expectPairOf(env, two, env.second, env.first);
	expect(await env.standing()).toBe(true);
	expect(env.reuses()).toEqual([{ grantId: env.grantId, tolerated: true }]);
	await env.refresh(one.refresh_token, env.second);
	await env.refresh(two.refresh_token, env.first);
}

const refusals = [
	{ name: 'a wrong client secret', code: 'invalid_client', proof: true },
	{ name: 'no proof', code: 'invalid_dpop_proof', proof: false },
] as const;

describe('refreshReuseGrace: a confidential client with one DPoP key per instance', () => {
	it('serves two concurrent refreshes, each bound to its own key', async () => {
		const env = await twoInstances();
		bothReadFirst(env);

		const [one, two] = await Promise.all([
			env.refresh(env.spent, env.first),
			env.refresh(env.spent, env.second),
		]);

		await expectBothServed(env, one, two);
	});

	it('serves the second instance a few milliseconds after the first', async () => {
		const env = await twoInstances();

		const one = await env.refresh(env.spent, env.first);
		env.clock.advance(5);
		const two = await env.refresh(env.spent, env.second);

		await expectBothServed(env, one, two);
	});

	it('serves one stored token at once, then again, and past the window revokes every pair', async () => {
		const env = await twoInstances();
		bothReadFirst(env);
		const [one, two] = await Promise.all([
			env.refresh(env.spent, env.first),
			env.refresh(env.spent, env.second),
		]);
		env.clock.advance(1_000);
		const three = await env.refresh(env.spent, env.second);
		await expectPairOf(env, three, env.second, env.first);
		env.clock.advance(GRACE);

		expect(await refused(env.refresh(env.spent, env.first))).toMatchObject({
			code: 'invalid_grant',
		});

		expect(await env.standing()).toBe(false);
		for (const [pair, key] of [
			[one, env.first],
			[two, env.second],
			[three, env.second],
		] as const) {
			const request = resourceRequest('DPoP', pair.access_token, [
				await proofFor(key, pair.access_token),
			]);
			expect(await env.oauth.authenticate(request, { resource })).toBeNull();
			expect(await refused(env.refresh(pair.refresh_token, key))).toMatchObject(
				{ code: 'invalid_grant' },
			);
		}
	});

	for (const { name, code, proof } of refusals) {
		const attempt = (env: Env) =>
			env.refresh(
				env.spent,
				proof ? env.second : null,
				proof ? 'wrong' : confidentialSecret,
			);

		it(`refuses ${name} beside a concurrent refresh, and issues it nothing`, async () => {
			const env = await twoInstances();
			const made = insertions(env);

			const [one, two] = await Promise.allSettled([
				env.refresh(env.spent, env.first),
				attempt(env),
			]);

			expect(one.status).toBe('fulfilled');
			expect(two).toMatchObject({ status: 'rejected', reason: { code } });
			expect(made).toEqual([]);
			expect(await env.standing()).toBe(true);
			expect(env.reuses()).toEqual([]);
		});

		it(`refuses ${name} inside the window, without revoking`, async () => {
			const env = await twoInstances();
			const one = await env.refresh(env.spent, env.first);
			env.clock.advance(5);
			const made = insertions(env);

			expect(await refused(attempt(env))).toMatchObject({ code });

			expect(made).toEqual([]);
			expect(await env.standing()).toBe(true);
			expect(env.reuses()).toEqual([]);
			await env.refresh(one.refresh_token, env.first);
		});
	}

	it('revokes the grant for the second instance past the window', async () => {
		const env = await twoInstances();
		const one = await env.refresh(env.spent, env.first);
		env.clock.advance(GRACE + 1);
		const made = insertions(env);

		expect(await refused(env.refresh(env.spent, env.second))).toMatchObject({
			code: 'invalid_grant',
			message: 'the refresh token was already used; the grant is revoked',
		});

		expect(made).toEqual([]);
		expect(await env.standing()).toBe(false);
		expect(env.reuses()).toEqual([{ grantId: env.grantId }]);
		expect(
			await refused(env.refresh(one.refresh_token, env.first)),
		).toMatchObject({ code: 'invalid_grant' });
	});
});
