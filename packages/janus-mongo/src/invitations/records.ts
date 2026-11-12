import type { Id, InvitationPatch, InvitationRecord } from '@softistx/janus';
import type { DocumentOf, TypedCollection } from '@softistx/mongo';
import type { invitations } from '../collections';
import { decode, encode, type Partition } from '../partition';

export type InvitationDocument = DocumentOf<typeof invitations>;

/** What every method needs: the typed `invitations` collection. */
export interface InvitationsContext {
	readonly collection: TypedCollection<typeof invitations>;
	/** `null` for the default layout; a name for `createMongoInvitations(db, { partition })`. */
	readonly partition: Partition;
}

export function toDocument(
	record: InvitationRecord,
	partition: Partition = null,
): InvitationDocument {
	return encode(partition, {
		_id: record.id,
		scope: record.scope,
		email: record.email,
		name: record.name,
		role: record.role,
		locale: record.locale,
		ref: record.ref ?? null,
		type: record.type ?? null,
		codeHash: record.codeHash,
		invitedBy: record.invitedBy,
		status: record.status,
		version: record.version,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
		expiresAt: record.expiresAt,
		acceptedBy: record.acceptedBy,
		acceptedAt: record.acceptedAt,
		revokedAt: record.revokedAt,
		revokedBy: record.revokedBy ?? null,
		resentBy: record.resentBy ?? null,
	});
}

// Rebuilt field by field, never spread: a spread would hand the core `_id`
// and the `id` getter `@softistx/mongo` adds.
export function toRecord(
	stored: InvitationDocument,
	partition: Partition = null,
): InvitationRecord {
	const document = decode(partition, stored);
	return {
		id: document._id,
		scope: document.scope,
		email: document.email,
		name: document.name,
		role: document.role,
		locale: document.locale,
		ref: document.ref ?? null,
		type: document.type ?? null,
		codeHash: document.codeHash,
		invitedBy: document.invitedBy as Id | null,
		status: document.status,
		version: document.version,
		createdAt: document.createdAt,
		updatedAt: document.updatedAt,
		expiresAt: document.expiresAt,
		acceptedBy: document.acceptedBy as Id | null,
		acceptedAt: document.acceptedAt,
		revokedAt: document.revokedAt,
		revokedBy: document.revokedBy ?? null,
		resentBy: document.resentBy ?? null,
	};
}

/** The patch without its absent keys: a key set to `undefined` is absent, never an erasure. */
export function definedOnly(patch: InvitationPatch): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(patch).filter(([, value]) => value !== undefined),
	);
}

/** Which index refused a write: the pending one, as opposed to `_id` or the code hash. */
export function onPendingIndex(
	keyPattern: Readonly<Record<string, unknown>> | undefined,
) {
	return (
		keyPattern?.['scope'] !== undefined && keyPattern?.['email'] !== undefined
	);
}
