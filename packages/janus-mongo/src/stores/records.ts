import type {
	Id,
	SessionRecord,
	TokenRecord,
	UserPatch,
	UserRecord,
} from '@softistx/janus';
import type { DocumentOf } from '@softistx/mongo';
import type { sessions, tokens, users } from '../collections';

// ─── Documents and records ────────────────────────────────────────────────
//
// Each record is rebuilt field by field, never spread from a document: a
// spread would hand the core `_id` and the `id` getter `@softistx/mongo` adds,
// and the port's records are exactly what it declares.

type UserDocument = DocumentOf<typeof users>;
type SessionDocument = DocumentOf<typeof sessions>;
type TokenDocument = DocumentOf<typeof tokens>;

export function toUserDocument(record: UserRecord): UserDocument {
	return structuredClone({
		_id: record.id,
		type: record.type,
		schemaVersion: record.schemaVersion,
		active: record.active,
		fields: record.fields,
		logins: [...record.logins],
		password: record.password,
		secondFactor:
			record.secondFactor === null
				? null
				: {
						...record.secondFactor,
						recoveryCodes: [...record.secondFactor.recoveryCodes],
					},
		// Left out when null: the reader maps absent to null, and a collection
		// whose validator predates the slot (`syncMongoStores` not yet run)
		// still accepts every write that does not set an avatar.
		...(record.avatar === null ? {} : { avatar: record.avatar }),
		emailVerifiedAt: record.emailVerifiedAt,
		// Left out when absent, as the avatar is.
		...(record.nameKey === undefined ? {} : { nameKey: record.nameKey }),
		...(record.phoneVerifiedAt === undefined
			? {}
			: { phoneVerifiedAt: record.phoneVerifiedAt }),
		...(record.socialLinksSince === undefined
			? {}
			: { socialLinksSince: record.socialLinksSince }),
		version: record.version,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
	});
}

/**
 * The fields a patch names, as one `$set`. A key present with `undefined` is
 * absent, as the port says — never an erasure. `password: null` is named, and
 * removes the password.
 */
export function toUserSet(patch: UserPatch): Record<string, unknown> {
	const set: Record<string, unknown> = { updatedAt: patch.updatedAt };

	for (const field of [
		'schemaVersion',
		'active',
		'fields',
		'logins',
		'password',
		'secondFactor',
		'avatar',
		'emailVerifiedAt',
		// `null` is stored, and read back as absent.
		'nameKey',
		'phoneVerifiedAt',
		'socialLinksSince',
	] as const) {
		if (patch[field] !== undefined) set[field] = patch[field];
	}

	return structuredClone(set);
}

export function toUser(document: UserDocument): UserRecord {
	const password = document.password;
	const secondFactor = document.secondFactor ?? null;
	const avatar = document.avatar ?? null;
	return {
		id: document._id as Id,
		type: document.type,
		schemaVersion: document.schemaVersion,
		active: document.active,
		fields: document.fields as UserRecord['fields'],
		logins: [...document.logins],
		password:
			password === null
				? null
				: { hash: password.hash, updatedAt: password.updatedAt },
		secondFactor:
			secondFactor === null
				? null
				: {
						method: secondFactor.method,
						secret: secondFactor.secret,
						confirmedAt: secondFactor.confirmedAt,
						lastStep: secondFactor.lastStep,
						recoveryCodes: [...(secondFactor.recoveryCodes ?? [])],
					},
		avatar:
			avatar === null ? null : { id: avatar.id, updatedAt: avatar.updatedAt },
		emailVerifiedAt: document.emailVerifiedAt,
		...(document.nameKey == null ? {} : { nameKey: document.nameKey }),
		...(document.phoneVerifiedAt == null
			? {}
			: { phoneVerifiedAt: document.phoneVerifiedAt }),
		...(document.socialLinksSince == null
			? {}
			: { socialLinksSince: document.socialLinksSince }),
		version: document.version,
		createdAt: document.createdAt,
		updatedAt: document.updatedAt,
	};
}

export function toSessionDocument(record: SessionRecord): SessionDocument {
	return {
		_id: record.id,
		tokenHash: record.tokenHash,
		userId: record.userId,
		authenticatedAt: record.authenticatedAt,
		expiresAt: record.expiresAt,
		revokedAt: record.revokedAt,
		createdAt: record.createdAt,
		// Left out when absent, as the avatar is: a record written before the
		// fields existed has none, and reads back without.
		...(record.device === undefined ? {} : { device: record.device }),
		...(record.lastUsedAt === undefined
			? {}
			: { lastUsedAt: record.lastUsedAt }),
		...(record.amr === undefined ? {} : { amr: [...record.amr] }),
	};
}

export function toSession(document: SessionDocument): SessionRecord {
	return {
		id: document._id,
		tokenHash: document.tokenHash,
		userId: document.userId as Id,
		authenticatedAt: document.authenticatedAt,
		expiresAt: document.expiresAt,
		revokedAt: document.revokedAt,
		createdAt: document.createdAt,
		...(document.device === undefined ? {} : { device: document.device }),
		...(document.lastUsedAt === undefined
			? {}
			: { lastUsedAt: document.lastUsedAt }),
		...(document.amr === undefined ? {} : { amr: [...document.amr] }),
	};
}

export function toTokenDocument(record: TokenRecord): TokenDocument {
	return {
		_id: record.tokenHash,
		kind: record.kind,
		userId: record.userId,
		address: record.address,
		codeHash: record.codeHash,
		attempts: record.attempts,
		...(record.amr === undefined ? {} : { amr: [...record.amr] }),
		expiresAt: record.expiresAt,
		spentAt: record.spentAt,
		createdAt: record.createdAt,
	};
}

export function toToken(document: TokenDocument): TokenRecord {
	return {
		tokenHash: document._id,
		kind: document.kind,
		userId: document.userId as Id,
		address: document.address,
		codeHash: document.codeHash ?? null,
		attempts: document.attempts ?? 0,
		...(document.amr === undefined ? {} : { amr: [...document.amr] }),
		expiresAt: document.expiresAt,
		spentAt: document.spentAt,
		createdAt: document.createdAt,
	};
}
