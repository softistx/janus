/** Deciding a pending authorization request: `approve` and `deny`. */

import { assertFresh } from '@softistx/janus';
import { mintOAuthSecret } from '../secrets';
import {
	approvalReceiptOf,
	type OAuthApprovalReceipt,
} from './approval-receipt';
import type { ApproveOptions, OAuthApprover } from './approve-types';
import { approverFacts, assertAuthTimeNotUnknown } from './approver-facts';
import { boundLister, checkBound } from './bound';
import { codeRecordOf } from './code-record';
import { consentDecision } from './consent-scopes';
import { OAuthError } from './errors';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';
import { isPushedId } from './par/request-uri';
import { redirectWith } from './params';
import { reopenGrant } from './reopen-grant';
import { SESSION_ENDED, sessionEnded } from './revoke-session';
import { createGrantUndo } from './undo-approval';

/** The errors an authorization response can carry when the user's request is refused (RFC 6749 §4.1.2.1, OpenID Connect Core §3.1.2.6, RFC 9470 §3). */
export type DenyError =
	| 'access_denied'
	| 'unmet_authentication_requirements'
	| 'login_required'
	| 'consent_required'
	| 'interaction_required'
	| 'temporarily_unavailable';

const DENY_ERRORS: ReadonlySet<string> = new Set<DenyError>([
	'access_denied',
	'unmet_authentication_requirements',
	'login_required',
	'consent_required',
	'interaction_required',
	'temporarily_unavailable',
]);

export type { ApproveOptions, OAuthApprover } from './approve-types';

export interface DenyOptions {
	/**
	 * The `error` the client is redirected with. Default `access_denied`; use
	 * `unmet_authentication_requirements` when the session cannot meet the
	 * `acr_values` or `max_age` the request asked for (RFC 9470).
	 * Any other value is a `TypeError`, and the request stays pending.
	 */
	readonly error?: DenyError;
	/** The `error_description` the client receives. Default: a sentence for the error. */
	readonly description?: string;
}

export interface Redirection {
	/** Send the user agent here (302). */
	readonly redirectTo: string;
}

export interface Approved extends Redirection {
	readonly grantId: string;
	/** What `grants.undoApproval` takes. Keep it on the server. */
	readonly receipt: OAuthApprovalReceipt;
}

/** With `freshWithin` set, the approver must be the `Authenticated` of a recent sign-in. */
export function assertApproverFresh(
	ctx: ServerContext,
	who: OAuthApprover,
	where: string,
): void {
	if (ctx.freshWithin === undefined) return;
	if (!('via' in who)) {
		throw new TypeError(
			`${where}: freshWithin is set, so pass the Authenticated that consent() or auth.authenticate() answered, not a bare user`,
		);
	}
	assertFresh(who.session, ctx.freshWithin, ctx.clock);
}

/**
 * The grant of a refused approval, put back as an undo would: the one it
 * created is revoked, the one it wrote over holds its earlier state, unless a
 * later consent changed it. A store without the `undo` capability keeps it.
 */
async function putBackGrant(
	ctx: ServerContext,
	userId: string,
	receipt: OAuthApprovalReceipt,
): Promise<void> {
	const { withdrawApproval, restoreGrant } = ctx.store;
	if (withdrawApproval === undefined || restoreGrant === undefined) return;
	await createGrantUndo(ctx).undoApproval({ id: userId }, receipt);
}

export async function approve(
	ctx: ServerContext,
	who: OAuthApprover,
	id: string,
	options: ApproveOptions,
): Promise<Approved> {
	const gone = () =>
		new OAuthError(
			'invalid_request',
			'the authorization request is unknown, already decided, or lapsed',
		);
	const { userId, amr, acr, authTime, sid } = approverFacts(
		who,
		options,
		'approve',
	); // before the request is consumed
	const bound = checkBound(options.bound, 'approve');
	if (bound !== undefined) boundLister(ctx, 'approve');
	assertApproverFresh(ctx, who, 'approve');

	if (isPushedId(id)) throw gone();
	const pending = await ctx.store.findAuthorizationRequest(id);
	const now = ctx.clock.now();
	if (pending === null || pending.expiresAt <= now) throw gone();
	assertAuthTimeNotUnknown(pending, options); // before the request is consumed
	const { scopes, authorizationDetails } = consentDecision(pending, options);
	// Only one concurrent caller gets the record: a double-submitted consent decides once.
	const taken = await ctx.store.consumeAuthorizationRequest(id, now);
	if (taken === null) throw gone();

	const { grant, previous } = await reopenGrant(
		ctx,
		userId,
		taken,
		scopes,
		bound,
		now,
		authorizationDetails,
		(pending.authorizationDetails ?? []).length === 0,
	);
	const code = mintOAuthSecret();
	const record = codeRecordOf(ctx, {
		code,
		taken,
		userId,
		grantId: grant.id,
		scopes,
		authorizationDetails,
		authTime,
		amr,
		acr,
		sid,
		now,
	});
	await ctx.store.insertOAuthCode(record);
	await emitOAuthEvent(ctx, {
		type: 'oauth.grant.created',
		clientId: taken.clientId,
		userId,
		data: {
			grantId: grant.id,
			resource: taken.resource,
			scopes,
			via: 'authorization_code',
		},
	});
	const receipt = approvalReceiptOf({
		grant,
		previous,
		by: { codeHash: record.codeHash },
		expiresAt: record.expiresAt,
	});
	// After the write: a session ended meanwhile takes the code, never answered.
	if (await sessionEnded(ctx, sid, now)) {
		await putBackGrant(ctx, userId, receipt);
		throw new OAuthError('invalid_request', SESSION_ENDED);
	}
	return {
		grantId: grant.id,
		receipt,
		redirectTo: redirectWith(taken.redirectUri, {
			code,
			state: taken.state,
			iss: ctx.issuer,
		}),
	};
}

export async function deny(
	ctx: ServerContext,
	id: string,
	options: DenyOptions = {},
): Promise<Redirection> {
	const error = options.error ?? 'access_denied';
	if (!DENY_ERRORS.has(error)) {
		throw new TypeError(`deny: \`${error}\` is not an authorization error`);
	}
	const taken = isPushedId(id)
		? null
		: await ctx.store.consumeAuthorizationRequest(id, ctx.clock.now());
	if (taken === null) {
		throw new OAuthError(
			'invalid_request',
			'the authorization request is unknown, already decided, or lapsed',
		);
	}
	await emitOAuthEvent(ctx, {
		type: 'oauth.request.denied',
		clientId: taken.clientId,
		data: { resource: taken.resource },
	});
	return {
		redirectTo: redirectWith(taken.redirectUri, {
			error,
			error_description:
				options.description ??
				(error === 'access_denied'
					? 'the user denied the request'
					: `the request was refused: ${error}`),
			state: taken.state,
			iss: ctx.issuer,
		}),
	};
}
