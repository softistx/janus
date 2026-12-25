/** Undoing an approval: the code or device approval closed, the grant written back. Every write is one conditional command. */

import {
	canonicalAuthorizationDetails,
	type OAuthGrantMatch,
	type OAuthGrantState,
	type OAuthStore,
} from '@softistx/janus-oauth';
import { detailsToDocument } from '../../details-field';
import { date } from '../../record-fields';
import { run } from '../../translate';
import type { StoreContext } from '../context';
import { keyOf } from '../scope';

type UndoMethods = Required<
	Pick<OAuthStore, 'withdrawApproval' | 'restoreGrant'>
>;

/** An unconsumed code is deleted; a consumed one stays, so a replay is still told. */
async function withdrawCode(
	{ collections: { codes }, partition }: StoreContext,
	codeHash: string,
	grantId: string,
) {
	const held = { _id: keyOf(partition, codeHash), grantId };
	const { deletedCount } = await codes.deleteOne({
		...held,
		consumedAt: null,
	});
	if (deletedCount === 1) return 'withdrawn' as const;
	const found = await codes.findOne(held);
	return found !== null && found.consumedAt !== null ? 'spent' : 'absent';
}

/** An approval not yet handed over is denied; a pending one names no grant, so it never matches. */
async function withdrawDevice(
	{ collections: { devices }, partition }: StoreContext,
	deviceCodeHash: string,
	grantId: string,
) {
	const held = { _id: keyOf(partition, deviceCodeHash), grantId };
	const { matchedCount } = await devices.updateOne(
		{ ...held, consumedAt: null, status: { $in: ['approved', 'denied'] } },
		{ $set: { status: 'denied' } },
	);
	if (matchedCount === 1) return 'withdrawn' as const;
	const found = await devices.findOne(held);
	return found !== null && found.consumedAt !== null ? 'spent' : 'absent';
}

/** The filter that matches a grant holding exactly `state`: a member it has not must be absent. */
const holding = (state: OAuthGrantState) => ({
	updatedAt: date(state.updatedAt),
	// Equality on the array: the same scopes, in the same order.
	scopes: [...state.scopes],
	...(state.bound === undefined
		? { bound: { $exists: false } }
		: { 'bound.type': state.bound.type, 'bound.id': state.bound.id }),
	authorizationDetails:
		state.authorizationDetails === undefined
			? { $exists: false }
			: canonicalAuthorizationDetails(state.authorizationDetails),
});

/** The write that puts `previous` back, removing the members it has not. */
function writing(previous: OAuthGrantState) {
	const { scopes, updatedAt, bound } = previous;
	const unset = {
		...(bound === undefined ? { bound: '' as const } : {}),
		...(previous.authorizationDetails === undefined
			? { authorizationDetails: '' as const }
			: {}),
	};
	return {
		$set: {
			scopes: [...scopes],
			updatedAt: date(updatedAt),
			...(bound === undefined
				? {}
				: { bound: { type: bound.type, id: bound.id } }),
			...detailsToDocument(previous),
		},
		...(Object.keys(unset).length === 0 ? {} : { $unset: unset }),
	};
}

async function restore(
	{ collections: { grants }, partition }: StoreContext,
	left: OAuthGrantMatch,
	previous: OAuthGrantState | null,
	at: Date,
) {
	const { matchedCount } = await grants.updateOne(
		{
			_id: keyOf(partition, left.id),
			userId: left.userId,
			revokedAt: null,
			...holding(left),
		},
		previous === null ? { $set: { revokedAt: date(at) } } : writing(previous),
	);
	return matchedCount === 1;
}

/** The `undo` capability. */
export function undoStore(context: StoreContext): UndoMethods {
	return {
		withdrawApproval: (by, grantId) =>
			run('withdrawApproval', () =>
				by.codeHash === undefined
					? withdrawDevice(context, by.deviceCodeHash, grantId)
					: withdrawCode(context, by.codeHash, grantId),
			),
		restoreGrant: (left, previous, at) =>
			run('restoreGrant', () => restore(context, left, previous, at)),
	};
}
