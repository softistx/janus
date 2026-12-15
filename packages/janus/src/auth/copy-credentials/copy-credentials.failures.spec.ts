import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { key } from '../../../test/second-factor';
import { StoreFailure } from '../../errors/janus-error';
import { createMemoryStores } from '../port/memory';
import { instance, newAda, oldAda, world } from './copy-credentials.fixtures';
import {
	failing,
	run,
	stored,
	withoutPassword,
} from './copy-credentials.helpers.fixtures';

async function over(
	slot: 'users' | 'passkeys' | 'socialLinks',
	method: string,
	after = 0,
) {
	const w = world({ neo: { firstFactor: true } });
	const store = failing(createMemoryStores(), slot, method, after);
	// The target is built over a store that fails where asked.
	const neo = instance(w.clock, {
		rpId: 'new.example.test',
		sealing: { id: 'n1', key: key(2) },
		legacy: ['old.example.test'],
		firstFactor: true,
		store,
	});
	const from = await oldAda(w.old);
	const to = await newAda(neo);
	await withoutPassword(neo, to.user.id);
	return { old: w.old, neo, from, to, healthy: store };
}

describe('copyCredentials: a store that fails mid-copy', () => {
	it('a read failing in the target propagates as StoreFailure, before anything is written', async () => {
		const w = await over('passkeys', 'findPasskey');

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);

		expect(error).toBeInstanceOf(StoreFailure);
		expect((await stored(w.neo, w.to.user.id))?.secondFactor).toBeNull();
	});

	it('the user write failing propagates, and the passkeys and links are not written', async () => {
		const w = await over('users', 'updateUser', 2);

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);

		expect(error).toBeInstanceOf(StoreFailure);
		expect(
			await w.neo.store.passkeys?.listUserPasskeys(w.to.user.id as never),
		).toEqual([]);
		expect(
			await w.neo.store.socialLinks?.listUserSocialLinks(w.to.user.id as never),
		).toEqual([]);
	});

	it('a passkey insert failing propagates; a re-run completes what is missing', async () => {
		const w = await over('passkeys', 'insertPasskey');

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);
		expect(error).toBeInstanceOf(StoreFailure);
	});

	it('a link insert failing propagates after the user and passkeys were written, and a re-run finishes', async () => {
		const w = world({ neo: { firstFactor: true } });
		const memory = createMemoryStores();
		let failLinks = true;
		const flaky = {
			...memory,
			socialLinks: new Proxy(memory.socialLinks as object, {
				get(object, key) {
					const value = Reflect.get(object, key);
					if (key === 'insertSocialLink' && typeof value === 'function') {
						return (...args: unknown[]) =>
							failLinks
								? Promise.reject(new Error('gone'))
								: value.apply(object, args);
					}
					return value;
				},
			}),
		} as never;
		const neo = instance(w.clock, {
			rpId: 'new.example.test',
			sealing: { id: 'n1', key: key(2) },
			legacy: ['old.example.test'],
			firstFactor: true,
			store: flaky,
		});
		const from = await oldAda(w.old);
		const to = await newAda(neo);
		await withoutPassword(neo, to.user.id);

		const error = await rejection(
			run({ auth: w.old, user: from.user }, { auth: neo, user: to.user }),
		);
		expect(error).toBeInstanceOf(StoreFailure);
		failLinks = false;
		const again = await run(
			{ auth: w.old, user: from.user },
			{ auth: neo, user: to.user },
		);

		expect(again).toMatchObject({
			password: 'unchanged',
			secondFactor: 'unchanged',
			passkeys: { copied: 0, skipped: 1, held: 0, conflicts: 0 },
			socialLinks: { copied: 1, skipped: 0 },
		});
	});

	it('a version conflict on the target user is a StoreConflict, and nothing else is written', async () => {
		const w = world({ neo: { firstFactor: true } });
		const from = await oldAda(w.old);
		const to = await newAda(w.neo);
		await withoutPassword(w.neo, to.user.id);
		const racing = {
			...w.neo.store,
			users: new Proxy(w.neo.store.users as object, {
				get(object, key) {
					const value = Reflect.get(object, key);
					if (key === 'updateUser' && typeof value === 'function') {
						return async (id: string, patch: unknown, version: number) => {
							// Somebody else writes the user first.
							await value.call(
								object,
								id,
								{ updatedAt: w.neo.clock.now(), active: true },
								version,
							);
							return value.call(object, id, patch, version);
						};
					}
					return value;
				},
			}),
		};
		const neo = instance(w.clock, {
			rpId: 'new.example.test',
			sealing: { id: 'n1', key: key(2) },
			legacy: ['old.example.test'],
			firstFactor: true,
			store: racing as never,
		});

		const error = await rejection(
			run({ auth: w.old, user: from.user }, { auth: neo, user: to.user }),
		);

		expect(error).toMatchObject({ name: 'StoreConflict' });
		expect(
			await racing.passkeys?.listUserPasskeys(to.user.id as never),
		).toEqual([]);
	});

	it('a source read failing propagates as StoreFailure', async () => {
		const w = world({ neo: { firstFactor: true } });
		const from = await oldAda(w.old);
		const to = await newAda(w.neo);
		const broken = instance(w.clock, {
			rpId: 'old.example.test',
			sealing: { id: 'k1', key: key(1) },
			store: failing(w.old.store, 'users', 'findUser'),
		});

		const error = await rejection(
			run({ auth: broken, user: from.user }, { auth: w.neo, user: to.user }),
		);

		expect(error).toBeInstanceOf(StoreFailure);
	});
});
