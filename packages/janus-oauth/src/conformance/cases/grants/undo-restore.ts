import { mintId } from '@softistx/janus';
import type {
	OAuthGrantMatch,
	OAuthGrantRecord,
	OAuthGrantState,
} from '../../../store/types';
import { equal } from '../../assert';
import { awkwardDetails, narrowerDetails } from '../../details-fixtures';
import { at, grantOf, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';
import { undoStoreOf } from './undo-store';

const group = 'grants';

/** What a `restoreGrant` call must find: the grant as it stands. */
function matchOf(grant: OAuthGrantRecord): OAuthGrantMatch {
	const { id, userId, scopes, updatedAt, bound, authorizationDetails } = grant;
	return {
		id,
		userId,
		scopes,
		updatedAt,
		...(bound === undefined ? {} : { bound }),
		...(authorizationDetails === undefined ? {} : { authorizationDetails }),
	};
}

const EARLIER: OAuthGrantState = { scopes: ['read'], updatedAt: at(-60_000) };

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
