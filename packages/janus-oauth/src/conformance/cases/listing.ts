import { mintId } from '@softistx/janus';
import { equal, ok, rejects } from '../assert';
import { accessOf, at, clientOf, grantOf, refreshOf, T0 } from '../fixtures';
import type { OAuthStoreCase } from '../types';

/**
 * The optional listing capability (`listClients`, `listClientGrants`,
 * `revokeClientGrants`): a store that implements none of them passes these
 * cases untried; one that implements any must keep all of its rules.
 */
export const listingCases: readonly OAuthStoreCase[] = [
	{
		id: 'clients.list',
		group: 'clients',
		name: 'lists clients in id order, a page at a time, with the grant types as written',
		async run({ store }) {
			if (store.listClients === undefined) return;
			for (const id of ['c', 'a', 'd', 'b', 'e']) {
				await store.upsertClient(
					clientOf({
						id,
						name: `Client ${id}`,
						...(id === 'a' ? { grantTypes: ['authorization_code'] } : {}),
					}),
				);
			}
			const first = await store.listClients({ limit: 2 });
			equal(
				first.items.map((c) => c.id),
				['a', 'b'],
				'first page',
			);
			ok(first.nextCursor !== null, 'a next cursor while more remain');
			equal(
				first.items[0]?.grantTypes,
				['authorization_code'],
				'grantTypes round-trip',
			);
			equal(first.items[1]?.grantTypes, undefined, 'absent stays absent');
			const second = await store.listClients({
				limit: 2,
				cursor: first.nextCursor ?? undefined,
			});
			equal(
				second.items.map((c) => c.id),
				['c', 'd'],
				'second page',
			);
			const last = await store.listClients({
				limit: 2,
				cursor: second.nextCursor ?? undefined,
			});
			equal(
				last.items.map((c) => c.id),
				['e'],
				'last page',
			);
			equal(last.nextCursor, null, 'no cursor after the last page');
			const all = await store.listClients();
			equal(all.items.length, 5, 'default limit holds them all');
			equal(all.nextCursor, null, 'no cursor when everything fits');
			await rejects(store.listClients({ limit: 0 }), 'a limit of 0 is refused');
		},
	},
	{
		id: 'clients.listEmpty',
		group: 'clients',
		name: 'lists no client from an empty store',
		async run({ store }) {
			if (store.listClients === undefined) return;
			equal(
				await store.listClients(),
				{ items: [], nextCursor: null },
				'empty',
			);
		},
	},
	{
		id: 'grants.listByClient',
		group: 'grants',
		name: 'lists the grants of one client, standing and revoked, whatever the user, in id order, a page at a time',
		async run({ store }) {
			if (store.listClientGrants === undefined) return;
			const ids = [0, 1, 2].map((n) => mintId(T0 + n));
			const mine = ids.map((id, n) =>
				grantOf({
					id,
					userId: mintId(T0 + 10 + n),
					clientId: 'client-1',
					resource: `https://api.example.com/r${n}`,
				}),
			);
			const other = grantOf({ id: mintId(T0 + 5), clientId: 'client-2' });
			for (const grant of [...mine, other]) await store.upsertGrant(grant);
			await store.revokeGrant(ids[1] as string, at(10));

			const first = await store.listClientGrants('client-1', { limit: 2 });
			equal(
				first.items.map((g) => g.id),
				[ids[0], ids[1]],
				'first page',
			);
			equal(first.items[1]?.revokedAt, at(10), 'a revoked grant is listed');
			const second = await store.listClientGrants('client-1', {
				limit: 2,
				cursor: first.nextCursor ?? undefined,
			});
			equal(
				second.items.map((g) => g.id),
				[ids[2]],
				'second page',
			);
			equal(second.nextCursor, null, 'no cursor after the last page');
			equal(
				await store.listClientGrants('nobody'),
				{ items: [], nextCursor: null },
				'a client without grants',
			);
		},
	},
	{
		id: 'grants.revokeByClient',
		group: 'grants',
		name: 'revokes the standing grants of one client with their tokens, counts only those it revoked, and leaves other clients alone',
		async run({ store }) {
			if (store.revokeClientGrants === undefined) return;
			const a = grantOf({
				id: mintId(T0),
				resource: 'https://api.example.com/a',
			});
			const b = grantOf({
				id: mintId(T0 + 1),
				resource: 'https://api.example.com/b',
			});
			const other = grantOf({ id: mintId(T0 + 2), clientId: 'client-2' });
			for (const grant of [a, b, other]) await store.upsertGrant(grant);
			await store.insertAccessToken(accessOf(a, 'a'));
			await store.insertRefreshToken(refreshOf(a, 'a'));
			await store.insertAccessToken(accessOf(other, 'o'));
			await store.revokeGrant(b.id, at(5));

			equal(
				await store.revokeClientGrants('client-1', at(10)),
				1,
				'one standing grant',
			);
			equal((await store.findGrant(a.id))?.revokedAt, at(10), 'grant revoked');
			equal(
				(await store.findGrant(b.id))?.revokedAt,
				at(5),
				'first revokedAt kept',
			);
			equal(
				(await store.findAccessToken(accessOf(a, 'a').tokenHash))?.revokedAt,
				at(10),
				'access token revoked',
			);
			equal(
				(await store.findRefreshToken(refreshOf(a, 'a').tokenHash))?.revokedAt,
				at(10),
				'refresh token revoked',
			);
			equal(
				(await store.findGrant(other.id))?.revokedAt,
				null,
				'other client kept',
			);
			equal(
				(await store.findAccessToken(accessOf(other, 'o').tokenHash))
					?.revokedAt,
				null,
				'other client token kept',
			);
			equal(
				await store.revokeClientGrants('client-1', at(20)),
				0,
				'idempotent',
			);
			equal(
				await store.revokeClientGrants('nobody', at(20)),
				0,
				'unknown client',
			);
		},
	},
	{
		id: 'grants.revokeClientForeign',
		group: 'grants',
		name: 'closes the access tokens whose own client is the revoked one even under another client grant, and keeps the grant owner tokens',
		async run({ store }) {
			if (store.revokeClientGrants === undefined) return;
			// A token exchange mints under the subject's grant (client A) a token
			// that belongs to the exchanging client B.
			const grantA = grantOf({ id: mintId(T0), clientId: 'client-a' });
			await store.upsertGrant(grantA);
			const own = accessOf(grantA, 'own');
			const foreign = accessOf(grantA, 'foreign', { clientId: 'client-b' });
			await store.insertAccessToken(own);
			await store.insertAccessToken(foreign);

			await store.revokeClientGrants('client-b', at(10));
			equal(
				(await store.findAccessToken(foreign.tokenHash))?.revokedAt,
				at(10),
				'the token of client B under the grant of A is closed',
			);
			equal(
				(await store.findAccessToken(own.tokenHash))?.revokedAt,
				null,
				'the token of A stands',
			);
			equal(
				(await store.findGrant(grantA.id))?.revokedAt,
				null,
				'grant A stands',
			);
		},
	},
	{
		id: 'grants.reopenRevoked',
		group: 'grants',
		name: 'upsertGrant re-opens a revoked grant: same id, revokedAt cleared',
		async run({ store }) {
			const grant = grantOf({ id: mintId(T0) });
			await store.upsertGrant(grant);
			await store.revokeGrant(grant.id, at(10));
			equal((await store.findGrant(grant.id))?.revokedAt, at(10), 'revoked');
			const reopened = await store.upsertGrant(
				grantOf({
					id: mintId(T0 + 1),
					userId: grant.userId,
					scopes: grant.scopes,
				}),
			);
			equal(reopened.id, grant.id, 'the grant keeps its id');
			equal(reopened.revokedAt, null, 'the answer is standing');
			equal(
				(await store.findGrant(grant.id))?.revokedAt,
				null,
				'revokedAt is cleared in the store',
			);
		},
	},
];
