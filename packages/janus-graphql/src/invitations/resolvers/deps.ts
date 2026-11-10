/** What every field's resolver reads, resolved once by `invitationResolvers()`. */

import type { DeviceCookieOptions } from '../../device';
import { denial } from '../../errors';
import { requireUser } from '../../helpers';
import type {
	AnyUser,
	Context,
	InvitationAction,
	InvitationAuth,
	InvitationResolversOptions,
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

/**
 * The inviter of an owner-side call: whatever `ctx.janus.user()` answers (an
 * API key's owner included), of `inviterType` when given, and let through by
 * `authorize`. A `false` is `NOT_FOUND`.
 */
export async function owner(
	{ options }: Deps,
	action: InvitationAction,
	scope: string,
	ctx: Context,
): Promise<AnyUser> {
	const user = await requireUser<AnyUser>(
		// `ctx.janus` is what `useJanus()` puts on every context.
		ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
		options.inviterType === undefined ? {} : { type: options.inviterType },
	);
	if ((await options.authorize(action, { user, scope }, ctx)) !== true) {
		throw denial('NOT_FOUND');
	}
	return user;
}
