/** `invitations.issue`: finds room, takes the place of a pending invitation for the same address, inserts, then checks the limit again. */

import { StoreConflict } from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import { MAX_PAGE_SIZE } from '../../pagination/cursor-page';
import type { Context } from '../context';
import type { InvitationRecord, InvitationStore } from '../port/types';
import { hashSecret, mintSecret } from '../secrets';
import type { InvitationsApi, IssuedInvitation } from '../types';
import { emitInvitation } from './events';
import {
	emailOf,
	inviterOf,
	localeOf,
	nameOf,
	refOf,
	roleOf,
	scopeOf,
} from './input';
import { issuedType } from './invited-type';
import { limitReached } from './limit';
import { toInvitation } from './to-invitation';
import { writeUnderVersion } from './write';

const WHERE = 'invitations.issue';
const ATTEMPTS = 3;

type Settings = NonNullable<Context['config']['invitations']>;
type IssueInput = Parameters<InvitationsApi['invitations']['issue']>[0];

export async function issueInvitation(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	input: IssueInput,
): Promise<IssuedInvitation> {
	const { clock } = context;
	const scope = scopeOf(WHERE, input?.scope);
	const email = emailOf(WHERE, input?.email);
	const name = nameOf(WHERE, input?.name);
	const role = roleOf(WHERE, input?.role);
	const locale = localeOf(WHERE, input?.locale);
	const invitedBy = inviterOf(WHERE, input?.invitedBy);
	const ref = refOf(WHERE, input?.ref);
	const type = issuedType(WHERE, settings, input?.type);

	await checkRoom(context, settings, invitations, scope, email);
	// The invitation this issue may replace: only the one pending before it began.
	const preexisting = await findPending(invitations, scope, email);

	const code = mintSecret();
	const createdAt = clock.now();
	const record: InvitationRecord = {
		id: mintId(createdAt.getTime()),
		scope,
		email,
		name,
		role,
		locale,
		ref,
		type,
		codeHash: hashSecret(code),
		invitedBy,
		status: 'pending',
		version: 0,
		createdAt,
		updatedAt: createdAt,
		expiresAt: new Date(createdAt.getTime() + settings.lifetimeMs),
		acceptedBy: null,
		acceptedAt: null,
		revokedAt: null,
	};

	await insertInPlaceOfPending(
		context,
		settings,
		invitations,
		record,
		preexisting?.id ?? null,
	);
	await checkTypeKept(settings, invitations, record);

	// The count after the insert stays as the race guard: two issues racing at
	// the limit both insert, both count the other, and both are refused.
	if (settings.maxPending !== null) {
		const pending = await invitations.countPendingInvitations(
			scope,
			clock.now(),
		);
		if (pending > settings.maxPending) {
			await withdraw(context, settings, invitations, record);
			throw limitReached(WHERE, settings);
		}
	}

	await emitInvitation(settings.events, 'invitation.issued', record, createdAt);
	return { invitation: toInvitation(record, type), code };
}

/**
 * With several types, a store that drops `type` would turn every invitation
 * into the first one listed: the record is read back once, and a store that
 * did not keep it is a `TypeError` naming the fix.
 */
async function checkTypeKept(
	settings: Settings,
	invitations: InvitationStore,
	record: InvitationRecord,
): Promise<void> {
	if (settings.types.length < 2) return;
	const stored = await invitations.findInvitation(record.id);
	if (stored === null || stored.type !== record.type) {
		throw new TypeError(
			`${WHERE}: the invitation store did not keep the invitation's type: with several invitation types, the store must keep \`type\` — update the adapter`,
		);
	}
}

/** Refuses a scope at its limit, unless this address's own pending invitation is about to make room. */
async function checkRoom(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	scope: string,
	email: string,
): Promise<void> {
	if (settings.maxPending === null) return;
	const now = context.clock.now();
	const pending = await invitations.countPendingInvitations(scope, now);
	if (pending < settings.maxPending) return;

	const held = await findPending(invitations, scope, email);
	if (held === null || held.expiresAt.getTime() <= now.getTime()) {
		throw limitReached(WHERE, settings);
	}
}

/**
 * Inserts the record. One pending invitation holds a scope and address, a
 * constraint of the store: when it refuses, the one that holds the place is
 * revoked — **lapsed or not**, it is still `pending` — and the insert is
 * tried again, a few times in case another issue wins the place meanwhile.
 *
 * **Only the invitation that was pending when this issue began is replaced**
 * (`replaceable`). One that appeared since is a concurrent issue's winner:
 * this issue loses to it with `INVITATION_PENDING` and leaves it pending, so
 * racing issues for one address end with exactly one pending invitation.
 */
async function insertInPlaceOfPending(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	record: InvitationRecord,
	replaceable: string | null,
): Promise<void> {
	for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
		if (await invitations.insertInvitation(record)) return;

		const held = await findPending(invitations, record.scope, record.email);
		if (held === null) continue;
		if (held.id !== replaceable) break;
		const revokedAt = context.clock.now();
		const written = await writeUnderVersion(invitations, held, {
			updatedAt: revokedAt,
			status: 'revoked',
			revokedAt,
		});
		// Changed since it was read: read it again on the next attempt.
		if (written.moved) continue;
		await emitInvitation(
			settings.events,
			'invitation.revoked',
			held,
			revokedAt,
		);
	}
	throw new StoreConflict(
		'pending',
		`${WHERE}: another pending invitation holds this scope and address`,
		{ operation: 'insertInvitation' },
	);
}

/** The pending invitation of an address in a scope — lapsed or not — or `null`. */
async function findPending(
	invitations: InvitationStore,
	scope: string,
	email: string,
): Promise<InvitationRecord | null> {
	let after: string | null = null;
	do {
		const page = await invitations.listScopeInvitations(scope, {
			status: 'pending',
			first: MAX_PAGE_SIZE,
			after,
		});
		const found = page.items.find((record) => record.email === email);
		if (found !== undefined) return found;
		after = page.nextCursor;
	} while (after !== null);
	return null;
}

/** Revokes an invitation made over the limit by a race; a failure there is warned of, the refusal stands. */
async function withdraw(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	record: InvitationRecord,
): Promise<void> {
	const revokedAt = context.clock.now();
	const [revoked] = await Promise.allSettled([
		invitations.updateInvitation(record.id, record.version, {
			updatedAt: revokedAt,
			status: 'revoked',
			revokedAt,
		}),
	]);
	if (revoked.status === 'rejected') {
		process.emitWarning(
			`janus: an invitation could not be revoked after its issue went over the limit: ${
				revoked.reason instanceof Error
					? revoked.reason.name
					: typeof revoked.reason
			}`,
			{ code: 'JANUS_INVITATION_REVOKE_FAILED' },
		);
		return;
	}
	await emitInvitation(
		settings.events,
		'invitation.revoked',
		record,
		revokedAt,
	);
}
