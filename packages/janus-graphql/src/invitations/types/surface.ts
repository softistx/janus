/** The part of `janus()`'s answer the invitation resolvers call. */

import type { InvitationsApi, Session } from '@softistx/janus';

/** The user as these resolvers read one. */
export type AnyUser = { readonly type: string; readonly id: string };

/**
 * What `janus()` answered, as these resolvers read it: the session `cookie`
 * and the `invitations` surface, which exists only for an instance configured
 * with `invitations`.
 */
export interface InvitationAuth extends InvitationsApi {
	readonly cookie: {
		serialize(token: string, session: Session): string;
	};
}
