import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	ada,
	adaGoogle,
	callbackOf,
	signInThrough,
	social,
} from '../../../test/social';
import { StoreFailure } from '../../errors/janus-error';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';
import { squatted } from './complete.unverified-holder.fixtures';

const theirs = { accountId: 'gh-eve', email: null, emailVerified: false };

describe("social.complete with unverifiedHolder: 'replace', and what the holder left waiting", () => {
	it('spends an e-mail change they asked for: its link no longer moves the account', async () => {
		const harness = await squatted(social({ unverifiedHolder: 'replace' }));
		const sent = await harness.auth.changeEmail.send(
			harness.user,
			'eve@example.test',
		);

		await signInThrough(harness, adaGoogle);

		expect(
			await rejection(harness.auth.changeEmail.confirm(sent.token)),
		).toMatchObject({ code: expect.stringMatching(/^TOKEN_/) });
		expect((await harness.auth.get(harness.user.id)).email).toBe(ada.email);
	});

	it('spends a link flow they started and had not completed', async () => {
		const harness = await squatted(social({ unverifiedHolder: 'replace' }));
		const start = await harness.auth.social.link(harness.current, {
			provider: 'github',
		});
		harness.github.answer('c2', theirs);

		await signInThrough(harness, adaGoogle);

		expect(
			await rejection(
				harness.auth.social.complete({
					callback: callbackOf(start, 'c2'),
					flow: start.flow,
					current: harness.current,
				}),
			),
		).toMatchObject({ code: 'FLOW_EXPIRED' });
		expect(await harness.auth.social.list(harness.user)).toHaveLength(1);
	});

	it('refuses a link flow of theirs that was at the provider while the owner arrived', async () => {
		const harness = await squatted(social({ unverifiedHolder: 'replace' }));
		const start = await harness.auth.social.link(harness.current, {
			provider: 'github',
			returnTo: '/settings',
		});
		harness.github.answer('c2', theirs);
		harness.clock.advance(1_000);
		// The owner signs in while the holder's provider call is in flight.
		const { exchange } = harness.github.provider;
		harness.github.provider.exchange = async (flow) => {
			await signInThrough(harness, adaGoogle);
			return exchange(flow);
		};

		const refused = await rejection(
			harness.auth.social.complete({
				callback: callbackOf(start, 'c2'),
				flow: start.flow,
				current: harness.current,
			}),
		);
		expect(refused).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: true });
		expect((refused as { returnTo?: unknown }).returnTo).toBeUndefined();
		expect(await harness.auth.social.list(harness.user)).toMatchObject([
			{ provider: 'google' },
		]);
	});

	it('lets a verified user complete a link started after the proof', async () => {
		const harness = await squatted(social({ unverifiedHolder: 'replace' }));
		const owner = await signInThrough(harness, adaGoogle);
		if (owner.status !== 'signedIn') throw new Error('expected a session');
		const current = await harness.auth.authenticate(bearer(owner.token));
		if (current === null) throw new Error('expected a session');
		const start = await harness.auth.social.link(current, {
			provider: 'github',
		});
		harness.github.answer('c2', { ...theirs, accountId: 'gh-ada' });

		expect(
			await harness.auth.social.complete({
				callback: callbackOf(start, 'c2'),
				flow: start.flow,
				current,
			}),
		).toMatchObject({ status: 'linked' });
	});
});

describe("social.complete with unverifiedHolder: 'replace', a policy that throws and an outage", () => {
	it('lets what the policy throws through, before anything is touched', async () => {
		const harness = await squatted(
			social({
				unverifiedHolder: () => {
					throw new Error('directory down');
				},
			}),
		);

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			message: 'directory down',
		});
		expect(
			await harness.auth.authenticate(bearer(harness.token)),
		).not.toBeNull();
		expect(harness.received).toEqual([]);
	});

	it("after the proof's write still sweeps the links, and the retry links a verified holder", async () => {
		const store = createMemoryStores();
		let calls = 0;
		let relinked = false;
		const failing: JanusStores = {
			...store,
			sessions: {
				...store.sessions,
				async revokeUserSessions(userId, at, except, issuedBefore) {
					calls += 1;
					// The only call is the one after the proof's write.
					if (calls === 1) {
						relinked = true;
						await store.socialLinks?.insertSocialLink({
							userId,
							provider: 'github',
							accountId: 'gh-eve',
							email: null,
							createdAt: at,
						});
						throw new StoreFailure('sessions down', { cause: null });
					}
					return store.sessions.revokeUserSessions(
						userId,
						at,
						except,
						issuedBefore,
					);
				},
			},
		};
		const harness = await squatted(
			social({ unverifiedHolder: 'replace', store: failing }),
		);

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'STORE_FAILED',
		});
		expect(relinked).toBe(true);
		expect((await harness.auth.get(harness.user.id)).emailVerified).toBe(true);
		expect(await harness.auth.social.list(harness.user)).toEqual([]);

		expect(await signInThrough(harness, adaGoogle)).toMatchObject({
			status: 'signedIn',
			linked: true,
			replaced: false,
		});
	});
});

describe("social.complete with unverifiedHolder: 'replace', and the owner who proves the address first", () => {
	it('refuses with VERSION_CONFLICT and revokes and drops nothing of the account', async () => {
		const store = createMemoryStores();
		let raced = false;
		const racing: JanusStores = {
			...store,
			users: {
				...store.users,
				async updateUser(id, patch, expectedVersion) {
					if (!raced) {
						raced = true;
						// The owner proves the address between the read and the write.
						await store.users.updateUser(
							id,
							{ emailVerifiedAt: new Date(), updatedAt: new Date() },
							expectedVersion,
						);
					}
					return store.users.updateUser(id, patch, expectedVersion);
				},
			},
		};
		const harness = await squatted(
			social({ unverifiedHolder: 'replace', store: racing }),
		);
		await store.socialLinks?.insertSocialLink({
			userId: harness.user.id,
			provider: 'github',
			accountId: 'gh-ada',
			email: null,
			createdAt: new Date(),
		});

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'VERSION_CONFLICT',
		});
		expect(raced).toBe(true);
		expect(
			await harness.auth.authenticate(bearer(harness.token)),
		).not.toBeNull();
		expect(await harness.auth.social.list(harness.user)).toMatchObject([
			{ provider: 'github' },
		]);
		expect(
			await store.socialLinks?.listUserSocialLinks(harness.user.id),
		).toHaveLength(1);
	});

	it('drops no link when the write itself fails with an outage', async () => {
		const store = createMemoryStores();
		const failing: JanusStores = {
			...store,
			users: {
				...store.users,
				async updateUser() {
					throw new StoreFailure('users down', { cause: null });
				},
			},
		};
		const harness = await squatted(
			social({ unverifiedHolder: 'replace', store: failing }),
		);
		await store.socialLinks?.insertSocialLink({
			userId: harness.user.id,
			provider: 'github',
			accountId: 'gh-ada',
			email: null,
			createdAt: new Date(),
		});

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'STORE_FAILED',
		});
		expect(
			await store.socialLinks?.listUserSocialLinks(harness.user.id),
		).toHaveLength(1);
	});
});
