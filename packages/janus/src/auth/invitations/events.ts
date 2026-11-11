/** The events `janus({ invitations: { events } })` is called with, and the step that sends one. */

import { type Id, mintId } from '../../ids/id';

/**
 * What happened to an invitation, once it is written:
 *
 * - `invitation.issued` — by `issue`, once the invitation is stored;
 * - `invitation.resent` — by `resend`: the old code stopped working;
 * - `invitation.revoked` — by `revoke`, and by an `issue` that took the place
 *   of a pending invitation for the same address;
 * - `invitation.accepted` — by `accept`, once the invitee is a user and the
 *   application's `onAccepted` returned.
 */
export type InvitationEventType =
	| 'invitation.issued'
	| 'invitation.resent'
	| 'invitation.revoked'
	| 'invitation.accepted';

/**
 * An invitation event: **the invitation named by id and scope, and nothing
 * else** — never the invited address, the name or the code. Whoever receives
 * it reads the rest from where it is kept, if they may.
 */
export interface InvitationEvent {
	/** A UUIDv7 minted for this event: the key to deliver it once. */
	readonly id: Id;
	readonly type: InvitationEventType;
	/** When the write landed: the `updatedAt` it wrote, not when the listener ran. */
	readonly occurredAt: Date;
	readonly invitationId: string;
	readonly scope: string;
	/** Who sent the invitation, or `null` when the system did. */
	readonly invitedBy: Id | null;
	/** Who acted (`revoke` and `resend`'s `by`); absent when the call named nobody. */
	readonly by?: string;
}

/**
 * What `janus({ invitations: { events } })` takes: called once per event,
 * **after** the write landed and before the call answers — awaited. A
 * listener that throws fails nothing: the write happened, and the call
 * answers as it would have. The failure is a `JANUS_EVENT_FAILED` warning
 * naming the event, never silence.
 */
export type InvitationEventListener = (
	event: InvitationEvent,
) => void | Promise<void>;

/** Hands one event to the listener after the write it reports. */
export async function emitInvitation(
	listener: InvitationEventListener | null,
	type: InvitationEventType,
	invitation: {
		readonly id: string;
		readonly scope: string;
		readonly invitedBy: Id | null;
	},
	occurredAt: Date,
	by?: string,
): Promise<void> {
	if (listener === null) return;

	const event: InvitationEvent = Object.freeze({
		id: mintId(occurredAt.getTime()),
		type,
		occurredAt: new Date(occurredAt.getTime()),
		invitationId: invitation.id,
		scope: invitation.scope,
		invitedBy: invitation.invitedBy,
		...(by === undefined ? {} : { by }),
	});
	try {
		await listener(event);
	} catch (failure) {
		process.emitWarning(
			`janus: the invitation events listener failed on ${type} ${event.id} for invitation ${invitation.id}: ${failure instanceof Error ? failure.name : typeof failure}`,
			{ code: 'JANUS_EVENT_FAILED' },
		);
	}
}
