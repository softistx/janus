/**
 * Invitations: the flows `auth.invitations` answers (`flows.ts`, `issue.ts`, `history.ts`),
 * what they accept (`input.ts`), the events (`events.ts`) and the conversion
 * to what the application sees (`to-invitation.ts`).
 *
 * Gathered here from the files beside this one.
 */

export type {
	InvitationEvent,
	InvitationEventListener,
	InvitationEventType,
} from './events';
export { invitationsApi } from './flows';
export { toInvitation } from './to-invitation';
