/**
 * The takeover: a hostile identity provider vouches for an address its tenant
 * does not own. Written at the seam S7's facade will use: the provider's
 * `exchange` answers what `connectionIdentity` makes of the claims, and the
 * core's `social.complete` runs against a real (memory) account.
 */

import { describe, expect, test } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	SocialError,
	type SocialProvider,
	scryptHasher,
} from '@softistx/janus';
import type { IDToken } from 'oauth4webapi';
import { z } from 'zod';
import { type ClaimPolicy, connectionIdentity } from './claims';

const person = z.strictObject({ email: z.email(), name: z.string() });
const victim = { email: 'ada@victim.test', name: 'Ada' };

/** A provider of one connection whose callback `code` carries these claims. */
function connectionProvider(
	policy: ClaimPolicy,
	claims: Record<string, unknown>,
) {
	const provider: SocialProvider = {
		async authorizationUrl(flow) {
			return new URL(`https://idp.test/authorize?state=${flow.state}`);
		},
		async exchange() {
			return connectionIdentity(
				policy,
				{ iss: 'i', aud: 'a', sub: 'hostile-1', ...claims } as IDToken,
				'exchange',
			);
		},
	};
	return provider;
}

async function attempt(policy: ClaimPolicy, claims: Record<string, unknown>) {
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock: fixedClock(Date.UTC(2026, 10, 4)),
		social: {
			providers: { tenant: connectionProvider(policy, claims) },
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
		},
	});
	const { user } = await auth.signUp({ ...victim, password: 'correct horse' });
	await auth.verifyEmail.proveFirst(user);
	const start = await auth.social.start({ provider: 'tenant' });
	const state = new URL(start.url).searchParams.get('state') ?? '';
	const callback = new URLSearchParams({ code: 'c', state });
	return {
		auth,
		user,
		run: () => auth.social.complete({ callback, flow: start.flow }),
	};
}

const tenant: ClaimPolicy = { domains: ['hostile.test'] };

describe('takeover through a connection', () => {
	test('a verified address outside the domains is not linked', async () => {
		const { auth, user, run } = await attempt(tenant, {
			email: victim.email,
			email_verified: true,
		});

		const error = await run().catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(SocialError);
		expect((error as SocialError).code).toBe('EMAIL_NOT_VERIFIED_FOR_LINK');
		expect(await auth.social.list(user)).toEqual([]);
	});

	test('a lookalike domain and a double address are not linked either', async () => {
		for (const email of [
			'ada@victim.test.hostile.test',
			'ada@victim.test@hostile.test',
		]) {
			const { auth, user, run } = await attempt(tenant, {
				email,
				email_verified: true,
			});
			const outcome = await run().catch((caught: unknown) => caught);
			expect(outcome).toBeInstanceOf(Error);
			expect(await auth.social.list(user)).toEqual([]);
		}
	});

	test('the domain policy does not link an address of another domain', async () => {
		const { auth, user, run } = await attempt(
			{ ...tenant, emailTrust: 'domain' },
			{ email: victim.email },
		);
		const error = await run().catch((caught: unknown) => caught);
		expect((error as SocialError).code).toBe('EMAIL_NOT_VERIFIED_FOR_LINK');
		expect(await auth.social.list(user)).toEqual([]);
	});

	test('control: the opt-in claim policy does link it, the trap the README names', async () => {
		const { auth, user, run } = await attempt(
			{ ...tenant, emailTrust: 'claim' },
			{ email: victim.email, email_verified: true },
		);
		const result = await run();
		expect(result.status).toBe('signedIn');
		expect(await auth.social.list(user)).toHaveLength(1);
	});
});
