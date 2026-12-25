import { mintId } from '@softistx/janus';
import type { OAuthGrantMatch } from '../../../store/types';
import { equal } from '../../assert';
import { awkwardDetails, narrowerDetails } from '../../details-fixtures';
import { at, grantOf, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';
import { EARLIER, group, matchOf } from './undo-match';
import { undoStoreOf } from './undo-store';

/** When `restoreGrant` writes nothing, and when only one call does. */
export const grantUndoRefusedCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.undo.mismatch',
		group,
		name: 'restoreGrant writes nothing when the grant does not hold exactly the state expected',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const grant = grantOf();
			await undo.upsertGrant(grant);
			const left = matchOf(grant);
			const others: readonly (readonly [string, OAuthGrantMatch])[] = [
				['another grant id', { ...left, id: mintId(T0 + 1) }],
				['another user', { ...left, userId: mintId(T0 + 1) }],
				['fewer scopes', { ...left, scopes: ['read'] }],
				['more scopes', { ...left, scopes: ['read', 'write', 'admin'] }],
				['scopes in another order', { ...left, scopes: ['write', 'read'] }],
				['another instant', { ...left, updatedAt: at(-1_233) }],
				[
					'details the grant has not',
					{ ...left, authorizationDetails: narrowerDetails() },
				],
			];
			for (const [what, expected] of others) {
				for (const previous of [EARLIER, null]) {
					equal(
						await undo.restoreGrant(expected, previous, at(5)),
						false,
						`restoreGrant expecting ${what}`,
					);
				}
			}
			equal(await undo.findGrant(grant.id), grant, 'the grant is as it was');
		},
	},
	{
		id: 'grants.undo.mismatchDetails',
		group,
		name: 'restoreGrant writes nothing when the grant holds other authorization details, or some where none are expected',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const grant = grantOf({ authorizationDetails: awkwardDetails() });
			await undo.upsertGrant(grant);
			const { authorizationDetails: _, ...none } = matchOf(grant);
			for (const expected of [
				none,
				{ ...none, authorizationDetails: narrowerDetails() },
				{ ...none, authorizationDetails: awkwardDetails().reverse() },
			]) {
				equal(
					await undo.restoreGrant(expected, EARLIER, at(5)),
					false,
					'restoreGrant expecting other details',
				);
			}
			equal(
				(await undo.findGrant(grant.id))?.scopes,
				grant.scopes,
				'the grant is as it was',
			);
		},
	},
	{
		id: 'grants.undo.revoked',
		group,
		name: 'restoreGrant never writes a revoked grant: it stays revoked, at its first instant',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const grant = grantOf();
			await undo.upsertGrant(grant);
			await undo.revokeGrant(grant.id, at(1));
			for (const previous of [EARLIER, null]) {
				equal(
					await undo.restoreGrant(matchOf(grant), previous, at(5)),
					false,
					'restoreGrant of a revoked grant',
				);
			}
			equal(
				await undo.findGrant(grant.id),
				{ ...grant, revokedAt: at(1) },
				'the grant stays revoked',
			);
		},
	},
	{
		id: 'grants.undo.concurrent',
		group,
		name: 'of concurrent restoreGrant calls expecting one state, exactly one writes',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const grant = grantOf();
			await undo.upsertGrant(grant);
			const answers = await Promise.all(
				Array.from({ length: 8 }, (_, one) =>
					undo.restoreGrant(
						matchOf(grant),
						one % 2 === 0 ? EARLIER : null,
						at(5),
					),
				),
			);
			equal(
				answers.filter((wrote) => wrote).length,
				1,
				'how many of 8 concurrent calls wrote',
			);
		},
	},
];
