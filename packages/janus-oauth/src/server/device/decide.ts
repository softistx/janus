/** Deciding a pending device authorization: what the user sees, `approveDevice` and `denyDevice`. */

import { mintId } from '@softistx/janus';
import {
	approvalReceiptOf,
	type OAuthApprovalReceipt,
} from '../approval-receipt';
import type { ApproveOptions, OAuthApprover } from '../approve-types';
import { approverFacts } from '../approver-facts';
import { assertDeviceDetailsStored } from '../authorization-details/stored';
import type { OAuthAuthorizationDetail } from '../authorization-details/types';
import { boundLister, checkBound } from '../bound';
import { consentDecision, emptyConsent } from '../consent-scopes';
import { assertApproverFresh } from '../decide';
import { OAuthError } from '../errors';
import { emitOAuthEvent } from '../events';
import type { ServerContext } from '../options';
import { narrowsGrant, settledDetails } from '../reopen-grant';
import { SESSION_ENDED, sessionEnded } from '../revoke-session';
import { settleApproval } from '../settle-approval';
import { usableGrant } from '../usable-grant';
import { requireDevice } from './options';
import { hashUserCode } from './user-code';

/** A pending device authorization, as the verification page shows it. */
export interface OAuthDeviceRequestView {
	readonly client: { readonly id: string; readonly name: string };
	readonly resource: string;
	/** What the client asked for; `approveDevice` may allow a subset. */
	readonly scopes: readonly string[];
	/**
	 * The authorization details (RFC 9396) the client asked for, validated:
	 * `[]` when it asked for none. **Render every one** on the verification
	 * page, on the device the user holds: `approveDevice` may allow fewer
	 * (`authorizationDetails`), never more, and allows all of them by default.
	 */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	/** When the device asked. */
	readonly createdAt: Date;
	readonly expiresAt: Date;
}

const gone = () =>
	new OAuthError(
		'invalid_request',
		'the user code is unknown, already decided, or lapsed',
	);

/**
 * What a dead code answers: `{ scopes: [] }` alone is refused as an empty
 * consent for a live code that asked for no details, so it is refused the
 * same way here, and a dead code stays indistinguishable from a live one
 * that cannot be approved this way.
 */
function unlessEmptyScopes(options: ApproveOptions): OAuthError {
	return options.scopes?.length === 0 &&
		options.authorizationDetails === undefined
		? emptyConsent()
		: gone();
}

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
		authorizationDetails: structuredClone(record.authorizationDetails ?? []),
		createdAt: record.createdAt,
		expiresAt: record.expiresAt,
	};
}

/**
 * The user allows the request: all its scopes and authorization details, or
 * a subset of each (the subset rule is the server's, and the same as
 * `approve`'s; the store stores what it is given). `invalid_scope` or
 * `invalid_authorization_details` for more than was asked.
 */
export async function approveDevice(
	ctx: ServerContext,
	who: OAuthApprover,
	userCode: string,
	options: ApproveOptions,
): Promise<{
	readonly grantId: string;
	readonly receipt: OAuthApprovalReceipt;
}> {
	requireDevice(ctx.device);
	// Before the user code is looked up: an empty list must not tell a live code from a dead one.
	if (
		options.scopes?.length === 0 &&
		options.authorizationDetails?.length === 0
	) {
		throw emptyConsent();
	}
	const { userId, amr, acr, authTime, sid } = approverFacts(
		who,
		options,
		'approveDevice',
	);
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
		throw unlessEmptyScopes(options);
	}
	const { scopes, authorizationDetails } = consentDecision(pending, options);
	// The standing grant keeps its id, so the approval can name it before the
	// grant is touched: the decision is the only write that can lose a race,
	// and a loser writes nothing.
	const found = await ctx.store.findUserGrant(
		userId,
		pending.clientId,
		pending.resource,
	);
	const standing = usableGrant(found, 'findUserGrant');
	// A revoked grant is never re-opened, and a narrowing approval closes the
	// standing one: either way the approval names a new grant.
	const held = settledDetails(
		authorizationDetails,
		(pending.authorizationDetails ?? []).length === 0,
		standing,
	);
	const standingId = standing?.id;
	const closes =
		standing === null ||
		standing.revokedAt !== null ||
		narrowsGrant(standing, scopes, bound, held);
	const grantId = closes || standingId === undefined ? mintId() : standingId;
	const decided = await ctx.store.decideDeviceAuthorization?.(
		userCodeHash,
		{
			status: 'approved',
			userId,
			grantId,
			scopes,
			...(authorizationDetails.length === 0 ? {} : { authorizationDetails }),
			...(authTime === undefined ? {} : { authTime: new Date(authTime) }),
			...(amr === undefined ? {} : { amr: [...amr] }),
			...(acr === undefined ? {} : { acr }),
			...(sid === undefined ? {} : { sid }),
		},
		now,
	);
	// Lost to a concurrent decision (or the code lapsed): nothing was written.
	if (decided == null) throw gone();
	// After the write, and before the grant's: a session ended meanwhile takes
	// the approval, and the grant is left as it was.
	if (await sessionEnded(ctx, sid, now)) {
		throw new OAuthError('invalid_request', SESSION_ENDED);
	}
	await assertDeviceDetailsStored(
		ctx,
		userCodeHash,
		authorizationDetails,
		'approveDevice',
	);
	const { grant, previous } = await settleApproval(ctx, {
		userId,
		pending,
		standing,
		scopes,
		authorizationDetails: held,
		bound,
		now,
		grantId,
		spare: userCodeHash,
		deviceCodeHash: pending.deviceCodeHash,
	});
	await emitOAuthEvent(ctx, {
		type: 'oauth.grant.created',
		clientId: pending.clientId,
		userId,
		data: {
			grantId,
			resource: pending.resource,
			scopes,
			via: 'device',
		},
	});
	await emitOAuthEvent(ctx, {
		type: 'oauth.device.decided',
		clientId: pending.clientId,
		userId,
		data: { decision: 'approved', grantId },
	});
	const receipt = approvalReceiptOf({
		grant,
		previous,
		by: { deviceCodeHash: pending.deviceCodeHash },
		expiresAt: pending.expiresAt,
	});
	return { grantId, receipt };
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
	await emitOAuthEvent(ctx, {
		type: 'oauth.device.decided',
		clientId: decided.clientId,
		data: { decision: 'denied' },
	});
}
