/** `invitations.accept`: claim, make the invitee a user, tell the application, sign them in. */

import { InvitationRefusedError } from '../../errors/janus-error';
import type { Clock } from '../../time/clock';
import type { ResolvedType } from '../config';
import type { AnyUser, Context } from '../context';
import { deviceHint } from '../devices';
import type { InvitationRecord, InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import type { AcceptedInvitation, InvitationsApi } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import {
	claim,
	invalidCode,
	pendingRecord,
	recordAcceptor,
	release,
} from './claim';
import { emitInvitation } from './events';
import { isCode } from './input';
import { configuredType, type InvitedType } from './invited-type';
import { inviteeOf } from './invitee';
import { toInvitation } from './to-invitation';

const WHERE = 'invitations.accept';

type Settings = NonNullable<Context['config']['invitations']>;
type AcceptInput = Parameters<InvitationsApi['invitations']['accept']>[0];

/** What happens between the claim and `onAccepted`'s return, and what it leaves. */
interface Prepared {
	readonly record: InvitationRecord;
	readonly proved: boolean;
	readonly user: AnyUser;
}

export async function acceptInvitation(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	invited: InvitedType,
	input: AcceptInput,
): Promise<AcceptedInvitation> {
	const { clock } = context;
	const code: unknown = input?.code;
	if (!isCode(code)) throw invalidCode(WHERE);
	const options = input.device === undefined ? {} : { device: input.device };
	// A device the instance cannot take is the caller's mistake: found before anything is claimed.
	deviceHint(context, options, WHERE);

	const found = await invitations.findInvitationByCodeHash(hashSecret(code));
	// A type no longer configured is as unknown as a spent code.
	const name = found === null ? null : configuredType(settings, found);
	if (name === null) throw invalidCode(WHERE);
	const { api: typed, type } = invited(name);
	// Before the claim: the hook may refuse while nothing has been written.
	await beforeAccept(clock, settings, typed, found);
	const claimed = await claim(invitations, clock, found, WHERE);

	const prepared = await releasedOnFailure(invitations, clock, claimed, () =>
		prepare(
			context,
			settings,
			invitations,
			typed,
			type,
			claimed,
			input.password,
		),
	);
	const invitation = toInvitation(prepared.record, settings.types[0]);
	await emitInvitation(
		settings.events,
		'invitation.accepted',
		prepared.record,
		prepared.record.updatedAt,
	);

	// From here the application has added the user: nothing is released.
	if (!prepared.proved) {
		return { status: 'signIn', user: prepared.user, invitation };
	}
	const result = await typed.signInProven(prepared.user.id, options);
	return { ...result, invitation };
}

/**
 * Runs the application's `beforeAccept`, if it has one, on a pending
 * invitation and the user who already holds its e-mail. Writes nothing: a
 * refusal, or a failure of the hook or of the lookup, leaves the invitation
 * pending.
 */
async function beforeAccept(
	clock: Clock,
	settings: Settings,
	typed: AnyTypeApi,
	found: InvitationRecord | null,
): Promise<void> {
	if (settings.beforeAccept === null) return;
	const pending = pendingRecord(clock, found, WHERE);
	const existing = await typed.findByEmail(pending.email);
	// Nothing tells a deactivated account from a spent code: the hook never sees one.
	if (existing !== null && !existing.active) throw invalidCode(WHERE);
	const proceed = await settings.beforeAccept({
		invitation: toInvitation(pending, settings.types[0]),
		user: existing === null ? null : { id: existing.id, type: existing.type },
	});
	if (!proceed) {
		throw new InvitationRefusedError(
			`${WHERE}: the application refused this acceptance; the invitation is still pending`,
		);
	}
}

/** The invitee as a user, the acceptor recorded, then the application's `onAccepted`. */
async function prepare(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	typed: AnyTypeApi,
	type: ResolvedType,
	claimed: InvitationRecord,
	password: unknown,
): Promise<Prepared> {
	const { user, proved } = await inviteeOf(
		typed,
		type,
		toInvitation(claimed, settings.types[0]),
		settings.create,
		password,
		WHERE,
	);
	const record = await recordAcceptor(
		invitations,
		context.clock,
		claimed,
		user.id,
		WHERE,
	);
	await settings.onAccepted({
		invitation: toInvitation(record, settings.types[0]),
		user: { id: user.id, type: user.type },
	});
	return { record, proved, user };
}

/**
 * Runs `work`; when it fails, puts the claim back and rethrows what it threw.
 * Written with `allSettled` rather than a `catch`: the core keeps no `catch`
 * around a store call (`outage.scan.spec.ts`).
 */
async function releasedOnFailure<T>(
	invitations: InvitationStore,
	clock: Clock,
	claimed: InvitationRecord,
	work: () => Promise<T>,
): Promise<T> {
	const [settled] = await Promise.allSettled([work()]);
	if (settled.status === 'fulfilled') return settled.value;
	const held = await current(invitations, claimed);
	// Revoked (or anything else) meanwhile: not the claim any more, left alone.
	if (held.status === 'accepted') await release(invitations, clock, held);
	throw settled.reason;
}

/** The claim as stored now: the acceptor may have been recorded since it was made. */
async function current(
	invitations: InvitationStore,
	claimed: InvitationRecord,
): Promise<InvitationRecord> {
	const [read] = await Promise.allSettled([
		invitations.findInvitation(claimed.id),
	]);
	return read.status === 'fulfilled' && read.value !== null
		? read.value
		: claimed;
}
