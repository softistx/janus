import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
	fixedClock,
	type InvitationsConfig,
	janus,
	mintId,
	scryptHasher,
} from '@softistx/janus';
import type { Db } from 'mongodb';
import { z } from 'zod';
import { startMongo, type TestServer } from '../../test/server';
import { createMongoStores, syncMongoStores } from '../stores';
import { createMongoInvitations, syncMongoInvitations } from '.';

/** `invitations.acceptAs` on a real mongod: what the claim writes, who wins it, and who may release it. */

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

// Stopping the replica set waits on mongod, which a loaded machine slows past 5 s.
afterAll(async () => {
	await server.stop();
}, 120_000);

const email = 'grace@example.test';
const password = 'correct horse';

/** A verified user and the invitation sent to their address, in a database of their own. */
async function invitedMember(
	database: string,
	config: Partial<Pick<InvitationsConfig, 'beforeAccept' | 'onAccepted'>> = {},
) {
	const db: Db = server.client.db(database);
	await syncMongoStores(db);
	await syncMongoInvitations(db);
	const store = createMongoInvitations(db);
	const clock = fixedClock(Date.UTC(2026, 10, 8));
	const auth = janus({
		user: z.strictObject({ email: z.email() }),
		password: { login: 'email' },
		hasher: scryptHasher({ cost: 10 }),
		clock,
		store: createMongoStores(db),
		invitations: {
			store,
			create: (invitation) => ({ email: invitation.email }),
			onAccepted: async () => {},
			...config,
		},
	});
	const { user } = await auth.signUp({ email, password });
	const { token } = await auth.verifyEmail.send(user);
	await auth.verifyEmail.confirm(token);
	const issued = await auth.invitations.issue({
		scope: 'org-1',
		email,
		name: 'Grace',
		role: 'member',
		invitedBy: mintId(),
	});
	const stored = async () => {
		const record = await store.findInvitation(issued.invitation.id);
		if (record === null) throw new Error('no invitation record');
		return record;
	};
	const input = { code: issued.code, user };
	return { auth, store, clock, user, input, stored };
}

const codeOf = (error: unknown) => (error as { code?: string }).code;

/** Holds every caller until `count` of them have read the pending record, so they race for the claim. */
function barrier(count: number) {
	const gate = Promise.withResolvers<void>();
	let arrived = 0;
	return async () => {
		arrived += 1;
		if (arrived === count) gate.resolve();
		await gate.promise;
		return true;
	};
}

describe('invitations.acceptAs on createMongoInvitations()', () => {
	it('writes the status, the acceptor and the time', async () => {
		const { auth, clock, user, input, stored } =
			await invitedMember('acceptAsWrites');
		clock.advance(60_000);

		await auth.invitations.acceptAs(input);

		const record = await stored();
		expect(record.status).toBe('accepted');
		expect(record.acceptedBy).toBe(user.id);
		expect(record.acceptedAt).toEqual(clock.now());
	});

	it('lets exactly one of concurrent claims win, and joins once', async () => {
		let joins = 0;
		const wait = barrier(5);
		const { auth, input, stored } = await invitedMember('acceptAsRace', {
			beforeAccept: wait,
			onAccepted: async () => {
				joins += 1;
			},
		});

		const settled = await Promise.allSettled(
			Array.from({ length: 5 }, () => auth.invitations.acceptAs(input)),
		);

		expect(settled.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
		expect(
			settled.flatMap((one) =>
				one.status === 'rejected' ? [codeOf(one.reason)] : [],
			),
		).toEqual(Array.from({ length: 4 }, () => 'INVITATION_INVALID'));
		expect(joins).toBe(1);
		expect((await stored()).version).toBe(1);
	});

	it('releases the claim when onAccepted throws, and the code then works', async () => {
		let calls = 0;
		const { auth, user, input, stored } = await invitedMember(
			'acceptAsRelease',
			{
				onAccepted: async () => {
					calls += 1;
					if (calls === 1) throw new Error('scope is full');
				},
			},
		);

		await expect(auth.invitations.acceptAs(input)).rejects.toThrow(
			'scope is full',
		);
		const released = await stored();
		expect(released.status).toBe('pending');
		expect(released.acceptedBy).toBeNull();
		expect(released.acceptedAt).toBeNull();

		await auth.invitations.acceptAs(input);
		expect((await stored()).acceptedBy).toBe(user.id);
		expect(calls).toBe(2);
	});

	it('leaves the winner’s claim alone when a concurrent call fails', async () => {
		const wait = barrier(2);
		const lost = Promise.withResolvers<void>();
		const { auth, user, input, stored } = await invitedMember('acceptAsLoser', {
			beforeAccept: wait,
			// The winner is still joining while the loser fails.
			onAccepted: () => lost.promise,
		});
		const calls = [1, 2].map(() =>
			auth.invitations.acceptAs(input).catch((error: unknown) => {
				lost.resolve();
				throw error;
			}),
		);

		const settled = await Promise.allSettled(calls);

		expect(settled.map((one) => one.status).sort()).toEqual([
			'fulfilled',
			'rejected',
		]);
		const record = await stored();
		expect(record.status).toBe('accepted');
		expect(record.acceptedBy).toBe(user.id);
		expect(record.version).toBe(1);
	});

	it('does not release a record written since its claim', async () => {
		const { auth, store, user, input, stored } = await invitedMember(
			'acceptAsStale',
			{
				// Another write lands between the claim and the failure.
				onAccepted: async ({ invitation }) => {
					const held = await store.findInvitation(invitation.id);
					if (held === null) throw new Error('no invitation record');
					await store.updateInvitation(held.id, held.version, {
						updatedAt: held.updatedAt,
					});
					throw new Error('join failed');
				},
			},
		);

		await expect(auth.invitations.acceptAs(input)).rejects.toThrow(
			'join failed',
		);

		const record = await stored();
		expect(record.status).toBe('accepted');
		expect(record.acceptedBy).toBe(user.id);
		expect(record.version).toBe(2);
	});
});
