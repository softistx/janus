/** What every field's resolver reads, resolved once by `invitationResolvers()`. */

import type { CursorPage, Invitation } from '@softistx/janus';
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
 * The stored invitation `id` names in `scope`, found by paging the scope's
 * list (the core has no read by id).
 *
 * Temporary, until nxgt-janus#577 (core `invitations.get({ id, scope })`). An id that names none is `NOT_FOUND`,
 * the answer `authorize` refusing would give, so existence is not revealed.
 */
export async function stored(
	{ invitations }: Deps,
	scope: string,
	id: string,
): Promise<Invitation> {
	let after: string | null = null;
	do {
		const page: CursorPage<Invitation> = await invitations
			.list(scope, { limit: 100, ...(after === null ? {} : { after }) })
			.then(undefined, rethrown);
		const found = page.items.find((one) => one.id === id);
		if (found !== undefined) return found;
		after = page.nextCursor;
	} while (after !== null);
	throw denial('NOT_FOUND');
}

/**
 * The inviter of an owner-side call: whatever `ctx.janus.user()` answers (an
 * API key's owner included), of `inviterType` when given, and let through by
 * `authorize`, which also gets `about`: what the call is about (an object, or a
 * function that reads it once the user is known, so an unknown id answers as a
 * refusal and never before the sign-in check). A `false` is `NOT_FOUND`.
 */
export async function owner(
	{ options }: Deps,
	action: InvitationAction,
	scope: string,
	ctx: Context,
	about: About | (() => Promise<About>) = {},
): Promise<AnyUser> {
	const user = await requireUser<AnyUser>(
		// `ctx.janus` is what `useJanus()` puts on every context.
		ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
		options.inviterType === undefined ? {} : { type: options.inviterType },
	);
	if (
		(await options.authorize(
			action,
			{ user, scope, ...(typeof about === 'function' ? await about() : about) },
			ctx,
		)) !== true
	) {
		throw denial('NOT_FOUND');
	}
	return user;
}
