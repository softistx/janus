import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';
import { newAda, oldAda, world } from './copy-credentials.fixtures';
import {
	armable,
	failing,
	hooked,
	run,
	withoutPassword,
} from './copy-credentials.helpers.fixtures';
import * as copy from './index';

/**
 * What a run leaves behind when it stops half way: the links withdrawn on a
 * mid-loop failure, an `afterWrite` that says what really remains, and one
 * partial event. Written first, run against the previous head.
 */

const none = {
	password: false,
	secondFactor: false,
	passkeys: false,
	socialLinks: false,
};
const onlyLinks = { ...none, socialLinks: true };
const onlyPasskeys = { ...none, passkeys: true };
const factorAndPassword = { ...none, password: true, secondFactor: true };

type Events = Record<string, unknown>[];

/** A store whose method `method` of `slot` runs `around(real, args)` in place of the real call. */
function intercept(
	stores: JanusStores,
	slot: 'users' | 'passkeys' | 'socialLinks',
	method: string,
	around: (
		real: (...args: unknown[]) => Promise<unknown>,
		args: unknown[],
	) => Promise<unknown>,
): JanusStores {
	const target = stores[slot] as unknown as Record<string, unknown>;
	const wrapped = new Proxy(target, {
		get(object, key) {
			const value = Reflect.get(object, key);
			if (key !== method || typeof value !== 'function') return value;
			return (...args: unknown[]) =>
				around((...a: unknown[]) => value.apply(object, a), args);
		},
	});
	return { ...stores, [slot]: wrapped } as JanusStores;
}

/** A source with two Google links, a proved target with no password. */
async function merge(options: { store?: JanusStores; events?: Events } = {}) {
	const events = options.events;
	const w = world({
		neo: {
			firstFactor: true,
			...(options.store === undefined ? {} : { store: options.store }),
			...(events === undefined
				? {}
				: { events: (e: UserEvent) => void events.push(e as never) }),
		},
	});
	const from = await oldAda(w.old);
	await w.old.store.socialLinks?.insertSocialLink({
		provider: 'google',
		accountId: 'google-ada-2',
		userId: from.user.id,
		email: 'ada@example.test',
		createdAt: w.old.clock.now(),
	});
	const to = await newAda(w.neo);
	await withoutPassword(w.neo, to.user.id);
	const sides = [
		{ auth: w.old, user: from.user },
		{ auth: w.neo, user: to.user },
	] as const;
	return { ...w, from, to, sides };
}
type Merged = Awaited<ReturnType<typeof merge>>;

const linksOf = (w: Merged) =>
	w.neo.store.socialLinks?.listUserSocialLinks(w.to.user.id as never);
const passkeysOf = (w: Merged) =>
	w.neo.store.passkeys?.listUserPasskeys(w.to.user.id as never);

/** Gives the target the source's factor first, so links or passkeys alone are no downgrade. */
async function factorFirst(w: Merged, events?: Events) {
	await run(w.sides[0], w.sides[1], factorAndPassword);
	if (events !== undefined) events.length = 0;
}

const credentialsCopied = (events: Events) =>
	events.filter((e) => e['type'] === 'user.credentialsCopied');

/** Once the first link landed, other user `rival` takes every Google account. */
function rivalAfterFirstLink(stores: JanusStores, box: { rival: string }) {
	let done = false;
	return hooked(stores, 'socialLinks', 'insertSocialLink', async () => {
		if (done || box.rival === '') return;
		done = true;
		for (const accountId of ['google-ada', 'google-ada-2']) {
			await stores.socialLinks?.insertSocialLink({
				provider: 'google',
				accountId,
				userId: box.rival as never,
				email: 'grace@example.test',
				createdAt: new Date(),
			});
		}
	});
}

describe('links: a mid-loop race or failure withdraws what the run inserted', () => {
	it('a link held by another user at position 2 withdraws the first link', async () => {
		const box = { rival: '' };
		const w = await merge({
			store: rivalAfterFirstLink(createMemoryStores(), box),
		});
		box.rival = (await newAda(w.neo, 'grace@example.test')).user.id;
		await factorFirst(w);

		const error = await rejection(run(w.sides[0], w.sides[1], onlyLinks));

		expect(error).toMatchObject({ reason: 'social-link-held' });
		expect(await linksOf(w)).toEqual([]);
		expect(
			(await w.neo.store.socialLinks?.listUserSocialLinks(box.rival as never))
				?.length,
		).toBe(1);
	});

	it('a StoreFailure at position 2 withdraws the first link', async () => {
		const stores = createMemoryStores();
		const w = await merge({
			store: failing(stores, 'socialLinks', 'insertSocialLink', 1),
		});
		await factorFirst(w);

		const error = (await rejection(
			run(w.sides[0], w.sides[1], onlyLinks),
		)) as Error;

		expect(error.name).toBe('StoreFailure');
		expect(await linksOf(w)).toEqual([]);
	});
});

describe('afterWrite says what really remains', () => {
	it('a passkeys-only run fully withdrawn is afterWrite false, with no event', async () => {
		const events: Events = [];
		const stores = createMemoryStores();
		const box = { id: '' };
		const w = await merge({
			events,
			store: hooked(stores, 'passkeys', 'insertPasskey', async () => {
				const record =
					box.id === '' ? null : await stores.users.findUser(box.id as never);
				if (record === null || !record.active) return;
				await stores.users.updateUser(
					record.id,
					{ updatedAt: new Date(), active: false } as never,
					record.version,
				);
			}),
		});
		await factorFirst(w, events);
		box.id = w.to.user.id;

		const error = await rejection(run(w.sides[0], w.sides[1], onlyPasskeys));

		expect(error).toMatchObject({
			reason: 'target-disabled',
			afterWrite: false,
		});
		expect(await passkeysOf(w)).toEqual([]);
		expect(credentialsCopied(events)).toEqual([]);
	});

	it('a first link held, nothing else written, is afterWrite false', async () => {
		const box = { rival: '' };
		const w = await merge({
			store: intercept(
				createMemoryStores(),
				'socialLinks',
				'insertSocialLink',
				async (real, args) => {
					const answer = (await real(...args)) as Record<string, unknown>;
					return box.rival === '' ? answer : { ...answer, userId: box.rival };
				},
			),
		});
		await factorFirst(w);
		box.rival = (await newAda(w.neo, 'grace@example.test')).user.id;

		const error = await rejection(run(w.sides[0], w.sides[1], onlyLinks));

		expect(error).toMatchObject({
			reason: 'social-link-held',
			afterWrite: false,
		});
	});

	it('a StoreFailure after the user write is reported as partial through the helper', async () => {
		const stores = createMemoryStores();
		const w = await merge({
			store: failing(stores, 'passkeys', 'insertPasskey', 0),
		});

		const error = await rejection(
			run(w.sides[0], w.sides[1], { ...factorAndPassword, passkeys: true }),
		);

		expect((error as Error).name).toBe('StoreFailure');
		const partial = (
			copy as unknown as { copiedBeforeFailure(e: unknown): unknown }
		).copiedBeforeFailure(error);
		expect(partial).toMatchObject({
			password: 'copied',
			passkeys: { copied: 0 },
		});
	});

	it('a failure before any write is not partial', async () => {
		const armed = armable(
			createMemoryStores(),
			'users',
			'updateUser',
			'disk is gone',
		);
		const w = await merge({ store: armed.stores });
		armed.arm();

		const error = await rejection(
			run(w.sides[0], w.sides[1], factorAndPassword),
		);

		expect(
			(
				copy as unknown as { copiedBeforeFailure(e: unknown): unknown }
			).copiedBeforeFailure(error),
		).toBeUndefined();
	});

	it('a refusal with the password written stays afterWrite true and reports what stayed', async () => {
		const box = { rival: '' };
		const w = await merge({
			store: rivalAfterFirstLink(createMemoryStores(), box),
		});
		box.rival = (await newAda(w.neo, 'grace@example.test')).user.id;

		const error = await rejection(
			run(w.sides[0], w.sides[1], { ...factorAndPassword, socialLinks: true }),
		);

		expect(error).toMatchObject({
			reason: 'social-link-held',
			afterWrite: true,
		});
		expect(
			(
				copy as unknown as { copiedBeforeFailure(e: unknown): unknown }
			).copiedBeforeFailure(error),
		).toMatchObject({ password: 'copied', socialLinks: { copied: 0 } });
	});
});

describe('a partial copy emits one partial event, a withdrawn one none', () => {
	it('emits user.credentialsCopied with partial true, the report of what stayed and no secret', async () => {
		const events: Events = [];
		const box = { rival: '' };
		const w = await merge({
			events,
			store: rivalAfterFirstLink(createMemoryStores(), box),
		});
		box.rival = (await newAda(w.neo, 'grace@example.test')).user.id;
		events.length = 0;

		await rejection(
			run(w.sides[0], w.sides[1], { ...factorAndPassword, socialLinks: true }),
		);

		const sent = credentialsCopied(events);
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({
			userId: w.to.user.id,
			partial: true,
			credentials: { password: 'copied', socialLinks: { copied: 0 } },
		});
		const text = JSON.stringify(sent[0]);
		const source = await w.old.store.users.findUser(w.from.user.id as never);
		for (const secret of [
			source?.password?.hash ?? '#',
			'google-ada',
			'google-ada-2',
		]) {
			expect(text).not.toContain(secret);
		}
	});

	it('a refusal before any write emits nothing', async () => {
		const events: Events = [];
		const w = await merge({ events });
		await w.neo.store.users.updateUser(
			w.to.user.id as never,
			{ updatedAt: new Date(), active: false } as never,
			(await w.neo.store.users.findUser(w.to.user.id as never))
				?.version as never,
		);
		events.length = 0;

		await rejection(run(w.sides[0], w.sides[1], factorAndPassword));

		expect(credentialsCopied(events)).toEqual([]);
	});

	it('a complete copy is not partial', async () => {
		const events: Events = [];
		const w = await merge({ events });
		events.length = 0;

		await run(w.sides[0], w.sides[1]);

		const sent = credentialsCopied(events);
		expect(sent).toHaveLength(1);
		expect(sent[0]?.['partial']).not.toBe(true);
	});
});

describe('withdrawal scope: only this target and the credential, never another user', () => {
	it('a rival that took the second passkey keeps it, and every delete is (target, credential)', async () => {
		const raw = createMemoryStores();
		const box = { rival: '' };
		const calls: unknown[][] = [];
		let first = true;
		const racing = intercept(
			raw,
			'passkeys',
			'insertPasskey',
			async (real, args) => {
				const answer = await real(...args);
				if (first && box.rival !== '') {
					first = false;
					const held = (await raw.passkeys?.findPasskey('cred-old' as never)) as
						| Record<string, unknown>
						| null
						| undefined;
					await raw.passkeys?.insertPasskey({
						...(held as object),
						credentialId: 'cred-two',
						userId: box.rival,
					} as never);
				}
				return answer;
			},
		);
		const store = intercept(
			racing,
			'passkeys',
			'deletePasskey',
			async (real, args) => {
				calls.push(args);
				return real(...args);
			},
		);
		const w = await merge({ store });
		const source = await w.old.store.passkeys?.findPasskey(
			w.from.credentialId as never,
		);
		if (source == null) throw new Error('expected a passkey');
		await w.old.store.passkeys?.insertPasskey({
			...source,
			credentialId: 'cred-two',
		});
		await factorFirst(w);
		box.rival = (await newAda(w.neo, 'grace@example.test')).user.id;

		const error = await rejection(run(w.sides[0], w.sides[1], onlyPasskeys));

		expect(error).toMatchObject({ reason: 'passkey-held' });
		expect(calls.length).toBeGreaterThan(0);
		for (const call of calls) expect(call[0]).toBe(w.to.user.id);
		expect((await raw.passkeys?.findPasskey('cred-two' as never))?.userId).toBe(
			box.rival,
		);
	});
});
