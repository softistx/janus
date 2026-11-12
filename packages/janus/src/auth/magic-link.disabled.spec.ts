import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { ada, hasher } from '../../test/auth';
import { rejection } from '../../test/rejection';
import { MagicLinkDisabledError } from '../errors/janus-error';
import { fixedClock } from '../time/clock';
import { janus } from './janus';
import { createMemoryStores } from './port/memory';
import type { JanusStores } from './port/types';

/** Every store method counted, so a refusal that touched one is seen. */
function counting(): { stores: JanusStores; calls: () => number } {
	let calls = 0;
	const wrap = <T extends object>(store: T): T =>
		new Proxy(store, {
			get(target, key, receiver) {
				const value = Reflect.get(target, key, receiver);
				if (typeof value !== 'function') return value;
				return (...args: unknown[]) => {
					calls += 1;
					return value.apply(target, args);
				};
			},
		});
	const stores = createMemoryStores();
	return {
		stores: {
			...stores,
			users: wrap(stores.users),
			tokens: wrap(stores.tokens),
			sessions: wrap(stores.sessions),
		},
		calls: () => calls,
	};
}

function app(magicLink: { enabled?: boolean } | undefined, store: JanusStores) {
	const auth = janus({
		user: z.strictObject({ email: z.email() }),
		store,
		hasher,
		clock: fixedClock(Date.UTC(2026, 8, 23)),
		...(magicLink === undefined ? {} : { magicLink }),
	});
	return { auth };
}

describe('magicLink.enabled', () => {
	it('refuses request, prepare and confirm with MAGIC_LINK_DISABLED, touching no store', async () => {
		const { stores, calls } = counting();
		const { auth } = app({ enabled: false }, stores);
		const before = calls();

		expect(auth.magicLink.enabled).toBe(false);
		for (const attempt of [
			() => auth.magicLink.request(ada.email),
			() => auth.magicLink.prepare(ada.email),
			() => auth.magicLink.confirm('token'),
		]) {
			const error = await rejection(attempt());
			expect(error).toBeInstanceOf(MagicLinkDisabledError);
			expect(error).toMatchObject({ code: 'MAGIC_LINK_DISABLED' });
		}
		expect(calls()).toBe(before);
	});

	it('issues no token for a known user while disabled', async () => {
		const stores = createMemoryStores();
		const on = app(undefined, stores).auth;
		await on.create({ email: ada.email });
		const off = app({ enabled: false }, stores).auth;

		await rejection(off.magicLink.request(ada.email));

		// The enabled twin on the same store issues only now: no earlier token lives.
		const issued = await on.magicLink.request(ada.email);
		expect(issued?.token).toBeString();
		expect(
			await rejection(off.magicLink.confirm(issued?.token ?? '')),
		).toMatchObject({ code: 'MAGIC_LINK_DISABLED' });
		// The refused confirm spent nothing: the enabled instance still redeems it.
		const signedIn = await on.magicLink.confirm(issued?.token ?? '');
		expect(signedIn).toBeDefined();
	});

	it('is on by default and when enabled is true or left out', async () => {
		for (const magicLink of [undefined, {}, { enabled: true }]) {
			const { auth } = app(magicLink, createMemoryStores());
			await auth.create({ email: ada.email });
			expect(auth.magicLink.enabled).toBe(true);
			expect((await auth.magicLink.request(ada.email))?.token).toBeString();
		}
	});
});
