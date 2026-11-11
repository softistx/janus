import type { SigningKeyStore } from './store';
import type { PublicSigningKey, SigningKeyRecord } from './types';

function copy(key: SigningKeyRecord): SigningKeyRecord {
	const date = (value: Date | null) =>
		value === null ? null : new Date(value.getTime());
	return {
		...key,
		publicJwk: { ...key.publicJwk },
		privateJwk: { ...key.privateJwk },
		createdAt: new Date(key.createdAt.getTime()),
		activateAt: new Date(key.activateAt.getTime()),
		activatedAt: date(key.activatedAt),
		retiredAt: date(key.retiredAt),
		publishUntil: date(key.publishUntil),
	};
}

/** The keys published at `now`, oldest first. */
function published(
	keys: ReadonlyMap<string, SigningKeyRecord>,
	now: Date,
): SigningKeyRecord[] {
	return [...keys.values()]
		.filter(
			(key) =>
				key.status !== 'retired' ||
				(key.publishUntil !== null &&
					key.publishUntil.getTime() > now.getTime()),
		)
		.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

/** A copy without the private JWK. */
function publicCopy(key: SigningKeyRecord): PublicSigningKey {
	const { privateJwk: _private, ...rest } = copy(key);
	return rest;
}

/**
 * The reference signing-key store, in memory. Each method does all its work
 * before its first `await`, so it is atomic on one event loop: two promotions
 * of one key never both win. Records are copied in and out. It holds nothing
 * beyond the process, and the private JWK in the clear.
 */
export function createMemorySigningKeys(): SigningKeyStore {
	const keys = new Map<string, SigningKeyRecord>();
	return {
		async findKeys(now) {
			return published(keys, now).map(copy);
		},
		async findCurrentKey() {
			const current = [...keys.values()].find(
				(key) => key.status === 'current',
			);
			return current === undefined ? null : copy(current);
		},
		async findPublicKeys(now) {
			return published(keys, now).map(publicCopy);
		},
		async insertKey(key) {
			const held = [...keys.values()].some(
				(one) => one.kid === key.kid || one.status === key.status,
			);
			if (held) return false;
			keys.set(key.kid, copy(key));
			return true;
		},
		async promote(kid, at, publishUntil) {
			const next = keys.get(kid);
			if (next === undefined || next.status !== 'next') return false;
			for (const [id, key] of keys) {
				if (key.status === 'current') {
					keys.set(id, {
						...key,
						status: 'retired',
						retiredAt: new Date(at.getTime()),
						publishUntil: new Date(publishUntil.getTime()),
					});
				}
			}
			keys.set(kid, {
				...next,
				status: 'current',
				activatedAt: new Date(at.getTime()),
			});
			return true;
		},
		async retire(kid, at, publishUntil) {
			const key = keys.get(kid);
			if (key === undefined || key.status === 'retired') return false;
			keys.set(kid, {
				...key,
				status: 'retired',
				retiredAt: new Date(at.getTime()),
				publishUntil: new Date(publishUntil.getTime()),
			});
			return true;
		},
	};
}
