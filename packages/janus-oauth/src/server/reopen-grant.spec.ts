import { describe, expect, it } from 'bun:test';
import { ada, resource, setup } from '../../test/flow';
import { reopenGrant } from './reopen-grant';

describe('reopenGrant', () => {
	it('throws a TypeError for an empty scope list, which would revoke the standing grant', async () => {
		const { store, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const ctx = { store } as never;
		await expect(
			reopenGrant(
				ctx,
				user.id,
				{ clientId: 'client-1', resource },
				[],
				undefined,
				new Date(),
			),
		).rejects.toBeInstanceOf(TypeError);
	});
});

describe('reopenGrant: authorization details replace, and narrowing sweeps (RFC 9396, D6)', () => {
	const pay = { type: 'payment', amount: 1, currency: 'EUR' } as const;
	const other = { type: 'payment', amount: 2, currency: 'EUR' } as const;
	const taken = { clientId: 'client-1', resource };

	async function held(details: readonly (typeof pay | typeof other)[]) {
		const { store, auth, oauth, ready, clock } = setup();
		await ready;
		const user = await auth.create(ada);
		const ctx = { store } as never;
		const { grant: first } = await reopenGrant(
			ctx,
			user.id,
			taken,
			['read'],
			undefined,
			clock.now(),
			details,
		);
		return { ctx, store, user, first, clock, oauth };
	}

	it('stores the details on a new grant, and none as no field', async () => {
		const { store, first } = await held([pay]);
		expect((await store.findGrant(first.id))?.authorizationDetails).toEqual([
			pay,
		]);
		const plain = await held([]);
		expect(
			'authorizationDetails' in
				((await plain.store.findGrant(plain.first.id)) ?? {}),
		).toBe(false);
	});

	it('widening (a detail added) keeps the grant and its tokens', async () => {
		const { ctx, store, user, first, clock } = await held([pay]);
		const { grant: again } = await reopenGrant(
			ctx,
			user.id,
			taken,
			['read'],
			undefined,
			clock.now(),
			[pay, other],
		);
		expect(again.id).toBe(first.id);
		expect((await store.findGrant(first.id))?.revokedAt).toBeNull();
		expect(again.authorizationDetails).toEqual([pay, other]);
	});

	it('leaving out a detail revokes the grant first, then re-opens it with the new ones', async () => {
		const { ctx, store, user, clock } = await held([pay, other]);
		let revoked = 0;
		const real = store.revokeGrant.bind(store);
		store.revokeGrant = ((...args: Parameters<typeof real>) => {
			revoked += 1;
			return real(...args);
		}) as typeof store.revokeGrant;
		const { grant: again } = await reopenGrant(
			ctx,
			user.id,
			taken,
			['read'],
			undefined,
			clock.now(),
			[pay],
		);
		expect(revoked).toBe(1);
		expect(again.revokedAt).toBeNull();
		expect(again.authorizationDetails).toEqual([pay]);
	});

	it('replacing a detail by another is narrowing; a reordered copy is not', async () => {
		const { ctx, store, user, clock } = await held([pay]);
		let revoked = 0;
		const real = store.revokeGrant.bind(store);
		store.revokeGrant = ((...args: Parameters<typeof real>) => {
			revoked += 1;
			return real(...args);
		}) as typeof store.revokeGrant;
		await reopenGrant(ctx, user.id, taken, ['read'], undefined, clock.now(), [
			{ currency: 'EUR', amount: 1, type: 'payment' } as typeof pay,
		]);
		expect(revoked).toBe(0);
		await reopenGrant(ctx, user.id, taken, ['read'], undefined, clock.now(), [
			other,
		]);
		expect(revoked).toBe(1);
	});

	it("a consent with no details removes the grant's, after revoking", async () => {
		const { ctx, store, user, first, clock } = await held([pay]);
		const { grant: again } = await reopenGrant(
			ctx,
			user.id,
			taken,
			['read'],
			undefined,
			clock.now(),
		);
		expect(again.id).not.toBe(first.id);
		expect((await store.findGrant(first.id))?.revokedAt).not.toBeNull();
		expect(
			'authorizationDetails' in ((await store.findGrant(again.id)) ?? {}),
		).toBe(false);
	});

	it('accepts details with no scope, and refuses neither', async () => {
		const { ctx, user, clock } = await held([]);
		await expect(
			reopenGrant(ctx, user.id, taken, [], undefined, clock.now(), [pay]),
		).resolves.toMatchObject({ grant: { scopes: [] } });
	});

	it('throws a TypeError naming the store when it drops the details of a grant', async () => {
		const { store, auth, ready, clock } = setup();
		await ready;
		const user = await auth.create(ada);
		const dropping = Object.create(store) as typeof store;
		dropping.upsertGrant = async (grant) => {
			const { authorizationDetails: _dropped, ...rest } = grant;
			return store.upsertGrant(rest);
		};
		const failure = reopenGrant(
			{ store: dropping } as never,
			user.id,
			taken,
			['read'],
			undefined,
			clock.now(),
			[pay],
		);
		await expect(failure).rejects.toBeInstanceOf(TypeError);
		await expect(failure).rejects.toThrow(
			/did not keep the authorizationDetails/,
		);
		await expect(failure).rejects.not.toThrow(/amount/);
	});
});
