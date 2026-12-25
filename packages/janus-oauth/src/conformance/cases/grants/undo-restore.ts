import { equal } from '../../assert';
import { awkwardDetails, narrowerDetails } from '../../details-fixtures';
import { at, grantOf } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';
import { EARLIER, group, matchOf } from './undo-match';
import { undoStoreOf } from './undo-store';

export const grantUndoRestoreCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.undo.restore',
		group,
		name: 'restoreGrant writes the previous consent in one go and removes the members it had not',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const grant = grantOf({ authorizationDetails: awkwardDetails() });
			await undo.upsertGrant(grant);

			equal(
				await undo.restoreGrant(matchOf(grant), EARLIER, at(5)),
				true,
				'restoreGrant of the grant as it stands',
			);
			const { authorizationDetails: _, ...rest } = grant;
			equal(
				await undo.findGrant(grant.id),
				{ ...rest, scopes: ['read'], updatedAt: at(-60_000) },
				'the restored grant: the earlier scopes and instant, no details, the rest unchanged',
			);
		},
	},
	{
		id: 'grants.undo.restoreDetails',
		group,
		name: 'restoreGrant writes the previous authorization details, and matches a list by value',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const grant = grantOf({ authorizationDetails: awkwardDetails() });
			await undo.upsertGrant(grant);

			equal(
				await undo.restoreGrant(
					{ ...matchOf(grant), authorizationDetails: awkwardDetails() },
					{ ...EARLIER, authorizationDetails: narrowerDetails() },
					at(5),
				),
				true,
				'restoreGrant with an equal copy of the details',
			);
			equal(
				(await undo.findGrant(grant.id))?.authorizationDetails,
				narrowerDetails(),
				'the earlier details',
			);
		},
	},
	{
		id: 'grants.undo.restoreBound',
		group,
		name: 'restoreGrant keeps or removes the bound object as the previous consent says, and matches it',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null || undo.listBoundGrants === undefined) return;
			const bound = { type: 'workspace', id: 'w-1' };
			const grant = grantOf({ bound });
			await undo.upsertGrant(grant);

			for (const other of [
				{ type: 'workspace', id: 'w-2' },
				{ type: 'team', id: 'w-1' },
				undefined,
			]) {
				const { bound: _, ...rest } = matchOf(grant);
				equal(
					await undo.restoreGrant(
						other === undefined ? rest : { ...rest, bound: other },
						EARLIER,
						at(5),
					),
					false,
					`restoreGrant expecting the bound object ${JSON.stringify(other)}`,
				);
			}

			equal(
				await undo.restoreGrant(matchOf(grant), { ...EARLIER, bound }, at(5)),
				true,
				'restoreGrant keeping the bound object',
			);
			const kept = await undo.findGrant(grant.id);
			equal(kept?.bound, bound, 'the bound object is kept');
			equal(
				kept !== null &&
					(await undo.restoreGrant(matchOf(kept), EARLIER, at(6))),
				true,
				'restoreGrant to a consent bound to none',
			);
			equal(
				(await undo.findGrant(grant.id))?.bound,
				undefined,
				'the bound object is removed',
			);
		},
	},
	{
		id: 'grants.undo.revoke',
		group,
		name: 'restoreGrant with no previous consent revokes the grant at the instant given',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const grant = grantOf();
			await undo.upsertGrant(grant);

			equal(
				await undo.restoreGrant(matchOf(grant), null, at(5)),
				true,
				'restoreGrant(left, null)',
			);
			equal(
				await undo.findGrant(grant.id),
				{ ...grant, revokedAt: at(5) },
				'revoked, the rest unchanged',
			);
		},
	},
];
