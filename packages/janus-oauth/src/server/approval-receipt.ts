/**
 * The receipt of one approval: what it wrote over a grant and what stood
 * before, as plain JSON an application keeps to undo it. It holds hashes
 * only, and stays on the server.
 */

import type {
	OAuthApprovalRef,
	OAuthGrantRecord,
	OAuthGrantState,
} from '../store/types';
import {
	canonicalAuthorizationDetails,
	isDetailSubset,
} from './authorization-details/canonical';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { isOAuthBound, sameBound } from './bound';

/** A grant's state in a receipt: what a consent sets, the date as ISO 8601. */
export interface OAuthApprovalState {
	readonly scopes: readonly string[];
	readonly updatedAt: string;
	readonly bound?: { readonly type: string; readonly id: string };
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
}

/**
 * What `approve` and `approveDevice` answer for `grants.undoApproval`. Keep it
 * on the server, as it is: never send it to a browser or to the client.
 */
export interface OAuthApprovalReceipt {
	readonly userId: string;
	readonly grantId: string;
	readonly clientId: string;
	readonly resource: string;
	/** The hash of the code, or of the device code, the approval left to spend. */
	readonly by: OAuthApprovalRef;
	/** When that code lapses, ISO 8601. */
	readonly expiresAt: string;
	/** The grant as this approval left it. */
	readonly left: OAuthApprovalState;
	/** The standing grant this approval wrote over; `null` when there was none. */
	readonly previous: OAuthApprovalState | null;
}

function stateOf(grant: OAuthGrantRecord): OAuthApprovalState {
	const { scopes, updatedAt, bound, authorizationDetails } = grant;
	return {
		scopes: [...scopes],
		updatedAt: updatedAt.toISOString(),
		...(bound === undefined
			? {}
			: { bound: { type: bound.type, id: bound.id } }),
		...(authorizationDetails === undefined || authorizationDetails.length === 0
			? {}
			: {
					authorizationDetails: structuredClone([...authorizationDetails]),
				}),
	};
}

/** The receipt of an approval that left `grant` over `previous`. */
export function approvalReceiptOf(approval: {
	readonly grant: OAuthGrantRecord;
	readonly previous: OAuthGrantRecord | null;
	readonly by: OAuthApprovalRef;
	readonly expiresAt: Date;
}): OAuthApprovalReceipt {
	const { grant, previous, by, expiresAt } = approval;
	return {
		userId: grant.userId,
		grantId: grant.id,
		clientId: grant.clientId,
		resource: grant.resource,
		by,
		expiresAt: expiresAt.toISOString(),
		left: stateOf(grant),
		previous: previous === null ? null : stateOf(previous),
	};
}

/** A receipt read back: validated, its dates as dates. */
export interface ParsedApproval {
	readonly userId: string;
	readonly grantId: string;
	readonly clientId: string;
	readonly resource: string;
	readonly by: OAuthApprovalRef;
	readonly expiresAt: Date;
	readonly left: OAuthGrantState;
	readonly previous: OAuthGrantState | null;
}

const HASH = /^[0-9a-f]{64}$/;

/** Names the member, never its value. */
const malformed = (member: string) =>
	new TypeError(`undoApproval: the receipt is malformed (${member})`);

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

function textOf(value: unknown, member: string): string {
	if (typeof value !== 'string' || value === '') throw malformed(member);
	return value;
}

function dateOf(value: unknown, member: string): Date {
	const date = new Date(textOf(value, member));
	if (Number.isNaN(date.getTime()) || date.toISOString() !== value) {
		throw malformed(member);
	}
	return date;
}

function refOf(value: unknown): OAuthApprovalRef {
	if (!isObject(value)) throw malformed('by');
	const { codeHash, deviceCodeHash } = value;
	const hash = codeHash ?? deviceCodeHash;
	if (
		(codeHash === undefined) === (deviceCodeHash === undefined) ||
		typeof hash !== 'string' ||
		!HASH.test(hash)
	) {
		throw malformed('by');
	}
	return codeHash === undefined ? { deviceCodeHash: hash } : { codeHash: hash };
}

function scopesOf(value: unknown, member: string): readonly string[] {
	if (!Array.isArray(value)) throw malformed(member);
	const scopes = value.map((scope) => textOf(scope, member));
	if (new Set(scopes).size !== scopes.length) throw malformed(member);
	return scopes;
}

/** A detail: an object with a `type`, JSON all through. */
const isDetail = (value: unknown): value is OAuthAuthorizationDetail =>
	isObject(value) && typeof value['type'] === 'string' && value['type'] !== '';

function detailsOf(
	value: unknown,
	member: string,
): readonly OAuthAuthorizationDetail[] {
	if (!Array.isArray(value) || value.length === 0 || !value.every(isDetail)) {
		throw malformed(member);
	}
	// A `TypeError` of its own for anything that is not JSON.
	canonicalAuthorizationDetails(value);
	return structuredClone(value);
}

function parsedState(value: unknown, member: string): OAuthGrantState {
	if (!isObject(value)) throw malformed(member);
	const { scopes, updatedAt, bound, authorizationDetails } = value;
	if (bound !== undefined && !isOAuthBound(bound)) {
		throw malformed(`${member}.bound`);
	}
	return {
		scopes: scopesOf(scopes, `${member}.scopes`),
		updatedAt: dateOf(updatedAt, `${member}.updatedAt`),
		...(bound === undefined
			? {}
			: { bound: { type: bound.type, id: bound.id } }),
		...(authorizationDetails === undefined
			? {}
			: {
					authorizationDetails: detailsOf(
						authorizationDetails,
						`${member}.authorizationDetails`,
					),
				}),
	};
}

/** An approval never leaves less than it found, so what an undo writes back stays within what it takes away. */
function assertWithin(previous: OAuthGrantState, left: OAuthGrantState): void {
	if (
		previous.scopes.some((scope) => !left.scopes.includes(scope)) ||
		!isDetailSubset(
			previous.authorizationDetails ?? [],
			left.authorizationDetails ?? [],
		) ||
		!sameBound(previous.bound, left.bound)
	) {
		throw new TypeError(
			'undoApproval: the receipt is malformed (previous allows more than left)',
		);
	}
}

/** The whole receipt validated, before any write: a `TypeError` otherwise. */
export function parseApprovalReceipt(receipt: unknown): ParsedApproval {
	if (!isObject(receipt)) throw malformed('receipt');
	const { userId, grantId, clientId, resource, by, expiresAt } = receipt;
	const { left: after, previous: before } = receipt;
	const left = parsedState(after, 'left');
	const previous = before === null ? null : parsedState(before, 'previous');
	if (previous !== null) assertWithin(previous, left);
	return {
		userId: textOf(userId, 'userId'),
		grantId: textOf(grantId, 'grantId'),
		clientId: textOf(clientId, 'clientId'),
		resource: textOf(resource, 'resource'),
		by: refOf(by),
		expiresAt: dateOf(expiresAt, 'expiresAt'),
		left,
		previous,
	};
}
