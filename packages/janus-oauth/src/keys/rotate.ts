import { type Duration, parseDuration } from '@softistx/janus';
import { generateSigningKey } from './generate';
import type { SigningKeyStore } from './store';
import type { SigningAlg } from './types';

/** The algorithm `rotateSigningKeys` generates keys with when `alg` is not given. */
export const DEFAULT_SIGNING_ALG: SigningAlg = 'ES256';

export interface RotateSigningKeysOptions {
	/** The instant the step runs at. */
	readonly now: Date;
	/** How long a `next` key is published before it signs: at least the longest a client caches the JWKS. `'1h'`, or ms. */
	readonly lead: Duration;
	/** How long a retired key stays published: at least the longest access token lifetime. */
	readonly retireAfter: Duration;
	/** How long a key signs before the next takes over. Default `'90d'`. */
	readonly every?: Duration;
	/** The algorithm of the keys generated. Default `'ES256'`; `'EdDSA'` is Ed25519. */
	readonly alg?: SigningAlg;
}

/** What one step did: the `kid`s it inserted and promoted. */
export interface SigningKeyRotation {
	readonly inserted: readonly string[];
	readonly promoted: readonly string[];
}

/**
 * One rotation step, for an application's scheduled job to call (an hourly
 * tick is enough). It reads the store and then:
 *
 * 1. with no `current` key (a fresh store, or the current one retired):
 *    promotes the oldest `next` key at once, else inserts a `current` one;
 * 2. promotes the `next` key once its `activateAt` has come;
 * 3. when the current key is `every - lead` old and no `next` exists,
 *    inserts a `next` key due at `now + lead`.
 *
 * Retired keys leave the JWKS by themselves, at `now + retireAfter` after
 * their retirement. Time is passed in and the step is idempotent: run twice,
 * it does nothing the second time, and two instances running at once do no
 * harm: the port keeps at most one `current` and one `next`, and promotion is
 * atomic, so the instance that loses an insert or a promotion re-reads.
 */
export async function rotateSigningKeys(
	store: SigningKeyStore,
	options: RotateSigningKeysOptions,
): Promise<SigningKeyRotation> {
	const { now } = options;
	const alg = options.alg ?? DEFAULT_SIGNING_ALG;
	const leadMs = parseDuration(options.lead, 'lead');
	const retireMs = parseDuration(options.retireAfter, 'retireAfter');
	const everyMs = parseDuration(options.every ?? '90d', 'every');
	if (everyMs <= leadMs) {
		throw new TypeError(
			'rotateSigningKeys: every must be longer than lead, or a key would be replaced before it signs',
		);
	}

	const inserted: string[] = [];
	const promoted: string[] = [];
	let keys = await store.findKeys(now);

	if (!keys.some((key) => key.status === 'current')) {
		const oldest = keys.find((key) => key.status === 'next');
		if (oldest !== undefined) {
			const until = new Date(now.getTime() + retireMs);
			if (await store.promote(oldest.kid, now, until)) {
				promoted.push(oldest.kid);
			}
		} else {
			const key = await generateSigningKey({
				alg,
				status: 'current',
				now,
				activateAt: now,
			});
			if (await store.insertKey(key)) return { inserted: [key.kid], promoted };
		}
		keys = await store.findKeys(now);
	}

	const due = keys.find(
		(key) => key.status === 'next' && key.activateAt.getTime() <= now.getTime(),
	);
	if (due !== undefined) {
		const until = new Date(now.getTime() + retireMs);
		if (await store.promote(due.kid, now, until)) promoted.push(due.kid);
		keys = await store.findKeys(now);
	}

	const current = keys.find((key) => key.status === 'current');
	const pending = keys.some((key) => key.status === 'next');
	const age =
		current === undefined
			? Number.POSITIVE_INFINITY
			: now.getTime() - (current.activatedAt ?? current.createdAt).getTime();
	if (!pending && age >= everyMs - leadMs) {
		const key = await generateSigningKey({
			alg,
			status: 'next',
			now,
			activateAt: new Date(now.getTime() + leadMs),
		});
		if (await store.insertKey(key)) inserted.push(key.kid);
	}
	return { inserted, promoted };
}
