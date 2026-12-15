/** Small helpers the `copyCredentials` specs share. No case lives here. */

import type { JanusStores } from '../port/types';
import type { SocialFlowStart } from '../types';
import type { Instance } from './copy-credentials.fixtures';
import { copyCredentials } from './index';

export const everything = {
	password: true,
	secondFactor: true,
	passkeys: true,
	socialLinks: true,
} as const;

export type Take = {
	[K in keyof typeof everything]: boolean;
};

/** Copies `from` to `to` with `take` (everything by default). */
export function run(
	from: { auth: Instance; user: { id: string } },
	to: { auth: Instance; user: { id: string } },
	take: Take = everything,
) {
	return copyCredentials({
		from: { auth: from.auth.auth, user: from.user },
		to: { auth: to.auth.auth, user: to.user },
		take,
	});
}

/** Removes the target's own password, as a user made by a social sign-up has none. */
export async function withoutPassword(instance: Instance, id: string) {
	const record = await instance.store.users.findUser(id as never);
	if (record === null) throw new Error('no such user');
	await instance.store.users.updateUser(
		record.id,
		{ updatedAt: instance.clock.now(), password: null },
		record.version,
	);
}

export const stored = async (instance: Instance, id: string) =>
	instance.store.users.findUser(id as never);

/** The handle an authenticator of `userId` reports. */
export const handleOf = (userId: string) =>
	Buffer.from(userId, 'utf8').toString('base64url');

/** Signs in through the fake Google, as the browser would come back. */
export async function googleSignIn(neo: Instance, subject = 'google-ada') {
	const start: SocialFlowStart = await neo.auth.social.start({
		provider: 'google',
	});
	neo.google.answer('c1', {
		accountId: subject,
		email: 'ada@example.test',
		emailVerified: true,
		name: 'Ada Lovelace',
	});
	const state = new URL(start.url).searchParams.get('state') ?? '';
	return neo.auth.social.complete({
		callback: new URLSearchParams({ code: 'c1', state }),
		flow: start.flow,
	});
}

/** A store whose method `name` of slot `slot` fails, after `after` calls. */
export function failing(
	stores: JanusStores,
	slot: 'users' | 'passkeys' | 'socialLinks',
	method: string,
	after = 0,
	message = 'disk is gone',
): JanusStores {
	let calls = 0;
	const target = stores[slot] as unknown as Record<string, unknown>;
	const wrapped = new Proxy(target, {
		get(object, key) {
			const value = Reflect.get(object, key);
			if (key !== method || typeof value !== 'function') return value;
			return (...args: unknown[]) => {
				calls += 1;
				if (calls > after) return Promise.reject(new Error(message));
				return value.apply(object, args);
			};
		},
	});
	return { ...stores, [slot]: wrapped } as JanusStores;
}

/**
 * A store whose method `name` of slot `slot` runs `after` once the real call
 * has landed: a race, where something else changes the target between two of
 * the copy's writes.
 */
export function hooked(
	stores: JanusStores,
	slot: 'users' | 'passkeys' | 'socialLinks',
	method: string,
	after: () => Promise<void>,
): JanusStores {
	const target = stores[slot] as unknown as Record<string, unknown>;
	const wrapped = new Proxy(target, {
		get(object, key) {
			const value = Reflect.get(object, key);
			if (key !== method || typeof value !== 'function') return value;
			return async (...args: unknown[]) => {
				const answer = await value.apply(object, args);
				await after();
				return answer;
			};
		},
	});
	return { ...stores, [slot]: wrapped } as JanusStores;
}

/** A store whose method `name` of slot `slot` always rejects, carrying `data` in its cause. */
export function broken(
	stores: JanusStores,
	slot: 'users' | 'passkeys' | 'socialLinks',
	method: string,
	data = 'disk is gone',
): JanusStores {
	return failing(stores, slot, method, 0, data);
}

/** Marks the e-mail of a user as unproved, as a squatter's account is. */
export async function unproveEmail(instance: Instance, id: string) {
	const record = await instance.store.users.findUser(id as never);
	if (record === null) throw new Error('no such user');
	await instance.store.users.updateUser(
		record.id,
		{ updatedAt: instance.clock.now(), emailVerifiedAt: null },
		record.version,
	);
}

/** A store whose method rejects with `message` once `arm()` is called. */
export function armable(
	stores: JanusStores,
	slot: 'users' | 'passkeys' | 'socialLinks',
	method: string,
	message: string,
) {
	let armed = false;
	const target = stores[slot] as unknown as Record<string, unknown>;
	const wrapped = new Proxy(target, {
		get(object, key) {
			const value = Reflect.get(object, key);
			if (key !== method || typeof value !== 'function') return value;
			return (...args: unknown[]) =>
				armed ? Promise.reject(new Error(message)) : value.apply(object, args);
		},
	});
	return {
		stores: { ...stores, [slot]: wrapped } as JanusStores,
		arm: () => {
			armed = true;
		},
	};
}
