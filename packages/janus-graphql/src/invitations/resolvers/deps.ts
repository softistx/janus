/** What every field's resolver reads, resolved once by `invitationResolvers()`. */

import type { Invitation } from '@softistx/janus';
import { GraphQLError } from 'graphql';
import type { DeviceCookieOptions } from '../../device';
import { denial, rethrown } from '../../errors';
import { requireUser } from '../../helpers';
import type {
	AnyUser,
	Context,
	InvitationAction,
	InvitationAuth,
	InvitationResolversOptions,
	InvitationSubject,
} from '../types';

export interface Deps {
	readonly auth: InvitationAuth;
	readonly invitations: InvitationAuth['invitations'];
	readonly options: InvitationResolversOptions;
	readonly answerCode: boolean;
	readonly answerToken: boolean;
	/** The device cookie's attributes, or `undefined` when devices are not tracked. */
	readonly device: DeviceCookieOptions | undefined;
}

export function depsOf(options: InvitationResolversOptions): Deps {
	const { auth } = options;
	if ((auth as Partial<InvitationAuth>).invitations === undefined) {
		throw new TypeError(
			'invitationResolvers(): auth has no invitations — give janus() `invitations`',
		);
	}
	if (typeof options.authorize !== 'function') {
		throw new TypeError(
			'invitationResolvers(): `authorize` is required — the core authorises nobody, so say who may invite into a scope',
		);
	}
	if (options.sendInvitation === undefined && options.answerCode !== true) {
		throw new TypeError(
			'invitationResolvers(): give `sendInvitation` (deliver the code) or `answerCode: true` — the code would reach nobody',
		);
	}
	return {
		auth,
		invitations: auth.invitations,
		options,
		answerCode: options.answerCode ?? false,
		answerToken: options.answerToken ?? false,
		device: options.device === true ? {} : options.device,
	};
}

/** What a call is about, beside the user and the scope. */
type About = Pick<InvitationSubject, 'input' | 'invitation' | 'page'>;

/**
 * The stored invitation `id` names in `scope`, read with the core's
 * `invitations.get`, or `null` when it names none (an unknown, malformed or
 * other-scope id).
 */
export async function stored(
	{ invitations }: Deps,
	scope: string,
	id: string,
): Promise<Invitation | null> {
	return invitations.get({ id, scope }).then(undefined, rethrown);
}

/**
 * The inviter of an owner-side call: whatever `ctx.janus.user()` answers (an
 * API key's owner included), of `inviterType` when given, and let through by
 * `authorize`, which also gets `about`: what the call is about (an object, or a
 * function that reads it once the user is known, so an unknown id answers as a
 * refusal and never before the sign-in check). A `false` is `NOT_FOUND`.
 *
 * When that function answers `null` (the id names no invitation), `authorize`
 * is still asked, with no `invitation`, and neither its answer nor an error it
 * throws matters, except a `GraphQLError` (a step-up), which is thrown as for a
 * known id: the call is otherwise `NOT_FOUND`. A known and an unknown id so take
 * the same path and answer the same, whoever the caller is.
 */
export async function owner(
	{ options }: Deps,
	action: InvitationAction,
	scope: string,
	ctx: Context,
	about: About | (() => Promise<About | null>) = {},
): Promise<AnyUser> {
	const user = await requireUser<AnyUser>(
		// `ctx.janus` is what `useJanus()` puts on every context.
		ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
		options.inviterType === undefined ? {} : { type: options.inviterType },
	);
	const known = typeof about === 'function' ? await about() : about;
	if (known === null) {
		try {
			await options.authorize(action, { user, scope }, ctx);
		} catch (error) {
			// A `GraphQLError` (a step-up) is answered as for a known id.
			if (error instanceof GraphQLError) throw error;
			// A callback that reads `subject.invitation` may throw here; the
			// answer is `NOT_FOUND` either way.
		}
		throw denial('NOT_FOUND');
	}
	if (
		(await options.authorize(action, { user, scope, ...known }, ctx)) !== true
	) {
		throw denial('NOT_FOUND');
	}
	return user;
}
