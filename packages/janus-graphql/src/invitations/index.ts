/**
 * The invitation surface, opt-in: `janusInvitationTypeDefs` beside your own
 * type definitions and `invitationResolvers({ auth, authorize, ... })` for its
 * fields. The owner side (`invitations`, `issueInvitation`, `resendInvitation`,
 * `revokeInvitation`) needs a signed-in user and your `authorize`; the
 * invitee side (`invitationPreview`, `acceptInvitation`) is open to whoever
 * holds the code, and a new invitee's accept sets the session cookie.
 */

export { invitationResolvers } from './resolvers';
export { janusInvitationTypeDefs } from './sdl';
export type {
	InvitationAction,
	InvitationAuth,
	InvitationResolvers,
	InvitationResolversOptions,
	InvitationSubject,
} from './types';
