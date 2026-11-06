import type {
	PasskeyRecord,
	PasskeyStore,
	SessionRecord,
	SocialLinkRecord,
	SocialLinkStore,
	TokenRecord,
	UserRecord,
} from '../auth/port/types';
import { mintId } from '../ids/id';

/**
 * Records the cases write. Every id is minted, so no two cases — and no two
 * records of one case — ever collide by accident; every collision a case
 * tests is one it wrote on purpose.
 */

export const at = (iso: string): Date => new Date(iso);

/** A fresh login, so each record holds its own unless a case says otherwise. */
const fresh = () => `user-${mintId()}@example.test`;

export function userRecord(overrides: Partial<UserRecord> = {}): UserRecord {
	const email = fresh();
	return {
		id: mintId(),
		type: 'user',
		schemaVersion: '1',
		active: true,
		fields: { email, name: { first: 'Ada', last: 'Lovelace' } },
		logins: [email],
		password: {
			hash: '$scrypt$ln=17,r=8,p=1$c2FsdA==$a2V5',
			updatedAt: at('2026-01-01T00:00:00.000Z'),
		},
		secondFactor: null,
		avatar: null,
		emailVerifiedAt: null,
		version: 0,
		createdAt: at('2026-01-01T00:00:00.000Z'),
		updatedAt: at('2026-01-01T00:00:00.000Z'),
		...overrides,
	};
}

export function sessionRecord(
	overrides: Partial<SessionRecord> = {},
): SessionRecord {
	return {
		id: mintId(),
		tokenHash: hexOf(mintId()),
		userId: mintId(),
		authenticatedAt: at('2026-01-01T00:00:00.000Z'),
		expiresAt: at('2099-01-01T00:00:00.000Z'),
		revokedAt: null,
		createdAt: at('2026-01-01T00:00:00.000Z'),
		...overrides,
	};
}

export function tokenRecord(overrides: Partial<TokenRecord> = {}): TokenRecord {
	return {
		tokenHash: hexOf(mintId()),
		kind: 'resetPassword',
		userId: mintId(),
		address: fresh(),
		codeHash: null,
		attempts: 0,
		expiresAt: at('2099-01-01T00:00:00.000Z'),
		spentAt: null,
		createdAt: at('2026-01-01T00:00:00.000Z'),
		...overrides,
	};
}

/** A link with its own minted account id, so no two collide by accident. */
export function socialLinkRecord(
	overrides: Partial<SocialLinkRecord> = {},
): SocialLinkRecord {
	return {
		provider: 'google',
		accountId: `acct-${mintId()}`,
		userId: mintId(),
		email: fresh(),
		createdAt: at('2026-01-01T00:00:00.000Z'),
		...overrides,
	};
}

/**
 * The `socialLinks` slot of the stores a case runs against. Every case that
 * calls it declares `needs: 'socialLinks'`, so the runner has already skipped
 * it when the slot is absent; the throw is for a case written without it.
 */
export function socialLinksOf(stores: {
	readonly socialLinks?: SocialLinkStore;
}): SocialLinkStore {
	if (stores.socialLinks === undefined) {
		throw new Error(
			'this case needs stores.socialLinks: declare needs: "socialLinks"',
		);
	}
	return stores.socialLinks;
}

/** A passkey with its own minted credential id, so no two collide by accident. */
export function passkeyRecord(
	overrides: Partial<PasskeyRecord> = {},
): PasskeyRecord {
	return {
		credentialId: `cred-${mintId()}`,
		userId: mintId(),
		publicKey: 'pQECAyYgASFYIEdA_-Zq0wFfX3k8w1x2yq9uZ7Jm',
		counter: 0,
		transports: ['internal', 'hybrid'],
		aaguid: '00000000-0000-0000-0000-000000000000',
		backupEligible: true,
		backedUp: false,
		name: 'Laptop',
		createdAt: at('2026-01-01T00:00:00.000Z'),
		lastUsedAt: null,
		...overrides,
	};
}

/**
 * The `passkeys` slot of the stores a case runs against. Every case that
 * calls it declares `needs: 'passkeys'`, so the runner has already skipped it
 * when the slot is absent; the throw is for a case written without it.
 */
export function passkeysOf(stores: {
	readonly passkeys?: PasskeyStore;
}): PasskeyStore {
	if (stores.passkeys === undefined) {
		throw new Error(
			'this case needs stores.passkeys: declare needs: "passkeys"',
		);
	}
	return stores.passkeys;
}

/** A 64-character hex string, shaped like a `sha256`, unique per call. */
function hexOf(seed: string): string {
	return seed.replace(/-/g, '').padEnd(64, '0').slice(0, 64);
}
