import type { StoreContext } from './context';
import { where } from './scope';

/** Which approvals a revoke spends: a grant's, a user's, a client's, a resource's or a session's. */
export type SpendScope =
	| { readonly grantId: string }
	| { readonly userId: string }
	| { readonly clientId: string }
	| { readonly sid: string }
	| { readonly resource: string | Readonly<Record<'$ne', string>> };

/**
 * Spends the approved, unconsumed device authorizations a revoke covers, at
 * `at`: `status: 'denied'` with `consumedAt` left null, so a later poll
 * answers `denied` (`access_denied`) and revokes nothing. A pending record has
 * no grant yet; a handed-over one is a replay and stays one. `spare` is the
 * `userCodeHash` of the approval that is being given right now. Answers how
 * many it spent.
 */
export async function spendDevices(
	{ collections, partition }: StoreContext,
	scope: SpendScope,
	spare?: string,
): Promise<number> {
	const spent = await collections.devices.updateMany(
		{
			...where(partition),
			...scope,
			status: 'approved',
			consumedAt: null,
			...(spare === undefined ? {} : { userCodeHash: { $ne: spare } }),
		},
		{ $set: { status: 'denied' } },
	);
	return spent.modifiedCount;
}
