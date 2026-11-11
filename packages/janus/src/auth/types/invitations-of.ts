/**
 * `auth.invitations` as `janus()` adds it: only when the configuration has the
 * `invitations` block.
 *
 * Part of what `janus()` hands back; `./janus` gathers it.
 */

import type { JanusConfig, MultiTypeConfig } from '../config';
import type { InvitationsApi } from './invitations';

/** The names `invitations.type` lists: one string, or the members of a list. */
export type InvitedNames<T> = T extends string
	? T
	: T extends readonly (infer N extends string)[]
		? N
		: never;

/**
 * The user types an invitation can be for: the names `invitations.type` lists
 * on an instance with several user types, else any string (a single-type
 * instance takes `type` or not, and the run-time check refuses a wrong one).
 */
type InvitableTypes<C extends JanusConfig> = C extends MultiTypeConfig
	? C extends { readonly invitations: { readonly type: infer T } }
		? [InvitedNames<T>] extends [never]
			? string
			: InvitedNames<T>
		: string
	: string;

/** `auth.invitations` — only when the configuration has the `invitations` block. */
export type InvitationsOf<C extends JanusConfig> = C extends {
	readonly invitations: object;
}
	? InvitationsApi<InvitableTypes<C>>
	: unknown;
