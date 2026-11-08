/**
 * `auth.invitations` as `janus()` adds it: only when the configuration has the
 * `invitations` block.
 *
 * Part of what `janus()` hands back; `./janus` gathers it.
 */

import type { JanusConfig } from '../config';
import type { InvitationsApi } from './invitations';

/** `auth.invitations` — only when the configuration has the `invitations` block. */
export type InvitationsOf<C extends JanusConfig> = C extends {
	readonly invitations: object;
}
	? InvitationsApi
	: unknown;
