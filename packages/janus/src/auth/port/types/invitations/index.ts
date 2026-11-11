/**
 * Invitations: an invitation's record, and the port a store implements for
 * them.
 *
 * **A port of its own, not a slot of `JanusStores`.** Invitations are opt-in
 * (`janus({ invitations })`), and a new required slot would break every
 * adapter that has not written it yet. It is not a `TokenKind` either: a
 * preview reads an invitation without spending it, a claim can be released,
 * and an organization lists its own. The rules every implementation keeps are
 * the store port's, in `./index`.
 */

export type {
	InvitationFilter,
	InvitationLapsedFilter,
	InvitationPageRequest,
} from './page';
export type {
	InvitationId,
	InvitationPatch,
	InvitationRecord,
	InvitationStatus,
} from './records';
export type { InvitationStore } from './store';
