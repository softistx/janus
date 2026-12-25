/** Shared setup of the `social.unverifiedHolder` and removed-link specs. No case lives here. */

import { bearer } from '../../../test/auth';
import { ada, password, type social } from '../../../test/social';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

type Harness = ReturnType<typeof social>;

/**
 * Somebody who is not `ada` signs up with her address and a password of their
 * own, and never proves the address: an unverified holder, with a live session.
 */
export async function squatted(harness: Harness) {
	const { user, token } = await harness.auth.signUp({ ...ada, password });
	const current = await harness.auth.authenticate(bearer(token));
	if (current === null) throw new Error('expected a session');
	harness.received.length = 0;
	return { ...harness, user, token, current };
}

/** The holder's own provider account: it vouches for no address. */
export const theirs = {
	accountId: 'gh-eve',
	email: null,
	emailVerified: false,
};

/** Links {@link theirs} to `userId`, as a link flow of theirs would have. */
export async function linkTheirs(store: JanusStores, userId: string) {
	await store.socialLinks?.insertSocialLink({
		userId: userId as never,
		provider: 'github',
		accountId: theirs.accountId,
		email: null,
		createdAt: new Date(Date.UTC(2026, 10, 4)),
	});
}

/**
 * A memory store whose methods can be replaced once the instance is wired:
 * `store` is what `janus()` takes, `parts` what a spec replaces or reads.
 * janus keeps the methods it was wired with, so each one forwards.
 */
export function tapped() {
	const parts = createMemoryStores();
	const forward = <T extends object>(part: T): T =>
		Object.fromEntries(
			Object.keys(part).map((name) => [
				name,
				(...args: unknown[]) =>
					(part[name as keyof T] as (...all: unknown[]) => unknown).apply(
						part,
						args,
					),
			]),
		) as T;
	const store = Object.fromEntries(
		Object.entries(parts).map(([name, part]) => [
			name,
			forward(part as object),
		]),
	) as unknown as JanusStores;
	return { store, parts };
}

/**
 * Runs `action` once, around the first call of `target[name]` made from now
 * on: another request arriving at that exact step. `ran` says the step was
 * reached.
 */
export function interrupt<T extends object>(
	target: T,
	name: keyof T,
	when: 'before' | 'after',
	action: (...args: unknown[]) => unknown,
) {
	const original = target[name] as (...args: unknown[]) => Promise<unknown>;
	const hook = { ran: false };
	const interrupted = async (...args: unknown[]) => {
		if (hook.ran) return original.apply(target, args);
		hook.ran = true;
		if (when === 'before') await action(...args);
		const answer = await original.apply(target, args);
		if (when === 'after') await action(...args);
		return answer;
	};
	target[name] = interrupted as T[keyof T];
	return hook;
}
