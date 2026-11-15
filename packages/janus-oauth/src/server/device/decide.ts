/** Deciding a pending device authorization: what the user sees, `approveDevice` and `denyDevice`. */

import { mintId } from '@softistx/janus';
import { boundLister, checkBound } from '../bound';
import {
	type ApproveOptions,
	assertApproverFresh,
	type OAuthApprover,
	validAmr,
} from '../decide';
import { OAuthError } from '../errors';
import type { ServerContext } from '../options';
import { narrowsGrant, openGrant } from '../reopen-grant';
import { requireDevice } from './options';
import { hashUserCode } from './user-code';

/** A pending device authorization, as the verification page shows it. */
export interface OAuthDeviceRequestView {
	readonly client: { readonly id: string; readonly name: string };
	readonly resource: string;
	/** What the client asked for; `approveDevice` may allow a subset. */
	readonly scopes: readonly string[];
	readonly expiresAt: Date;
}

const gone = () =>
	new OAuthError(
		'invalid_request',
		'the user code is unknown, already decided, or lapsed',
	);

/** The pending request `userCode` names, or `null` when unknown, decided or lapsed. */
export async function deviceRequest(
	ctx: ServerContext,
	userCode: string,
): Promise<OAuthDeviceRequestView | null> {
	requireDevice(ctx.device);
	const record = await ctx.store.findDeviceAuthorization?.(
		hashUserCode(userCode),
	);
	if (
		record == null ||
		record.status !== 'pending' ||
		record.expiresAt <= ctx.clock.now()
	) {
		return null;
	}
	const client = await ctx.store.findClient(record.clientId);
	if (client === null) return null;
	return {
		client: { id: client.id, name: client.name },
		resource: record.resource,
		scopes: [...record.scopes],
		expiresAt: record.expiresAt,
	};
}

/**
 * The user allows the request: all its scopes, or a subset (the subset rule
 * is the server's; the store stores what it is given).
 */
export async function approveDevice(
	ctx: ServerContext,
	who: OAuthApprover,
	userCode: string,
	options: ApproveOptions,
): Promise<{ readonly grantId: string }> {
	requireDevice(ctx.device);
	const userId = 'via' in who ? who.user.id : who.id;
	const amr = validAmr(options.amr);
	const bound = checkBound(options.bound, 'approveDevice');
	if (bound !== undefined) boundLister(ctx, 'approveDevice');
	assertApproverFresh(ctx, who, 'approveDevice');

	const userCodeHash = hashUserCode(userCode);
	const pending = await ctx.store.findDeviceAuthorization?.(userCodeHash);
	const now = ctx.clock.now();
	if (
		pending == null ||
		pending.status !== 'pending' ||
		pending.expiresAt <= now
	) {
		throw gone();
	}
	const scopes = [...new Set(options.scopes ?? pending.scopes)].sort();
	if (scopes.some((scope) => !pending.scopes.includes(scope))) {
		throw new OAuthError(
			'invalid_scope',
			'a scope was not asked for: a user may allow fewer scopes, never more',
		);
	}
	// The standing grant keeps its id, so the approval can name it before the
	// grant is touched: the decision is the only write that can lose a race,
	// and a loser writes nothing.
	const standing = await ctx.store.findUserGrant(
		userId,
		pending.clientId,
		pending.resource,
	);
	const grantId = standing?.id ?? mintId();
	const authTime =
		options.authTime ??
		('via' in who ? who.session.authenticatedAt : undefined);
	const decided = await ctx.store.decideDeviceAuthorization?.(
		userCodeHash,
		{
			status: 'approved',
			userId,
			grantId,
			scopes,
			...(authTime === undefined ? {} : { authTime: new Date(authTime) }),
			...(amr === undefined ? {} : { amr: [...amr] }),
			...(options.acr === undefined ? {} : { acr: options.acr }),
		},
		now,
	);
	// Lost to a concurrent decision (or the code lapsed): nothing was written.
	if (decided == null) throw gone();
	// A narrower consent closes the earlier tokens and the other held
	// approvals; the approval just won is spared from that spend.
	if (narrowsGrant(standing, scopes, bound)) {
		await ctx.store.revokeGrant(standing.id, now, { spare: userCodeHash });
	}
	const grant = await openGrant(
		ctx,
		userId,
		pending,
		scopes,
		bound,
		now,
		grantId,
	);
	// A concurrent first consent created the grant under another id: the
	// decided approval would name a grant that does not exist.
	if (grant.id !== grantId) {
		throw new OAuthError(
			'invalid_request',
			'another consent for this client raced this one: ask the device for a new code',
		);
	}
	return { grantId: grant.id };
}

/** The user refuses: the client's next poll is `access_denied`. */
export async function denyDevice(
	ctx: ServerContext,
	userCode: string,
): Promise<void> {
	requireDevice(ctx.device);
	const decided = await ctx.store.decideDeviceAuthorization?.(
		hashUserCode(userCode),
		{ status: 'denied' },
		ctx.clock.now(),
	);
	if (decided == null) throw gone();
}
