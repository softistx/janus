import { mintId } from '@softistx/janus';
import type { OAuthStore } from '../../../store/types';
import { equal, ok } from '../../assert';
import {
	approvalOf,
	at,
	deviceOf,
	deviceStoreOf,
	grantOf,
	hashOf,
	T0,
} from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

/** The three revokes that spend an approval, each by what it names. */
const REVOKES: readonly {
	readonly name: string;
	readonly run: (
		store: OAuthStore,
		grant: { id: string; userId: string; clientId: string },
	) => Promise<unknown> | undefined;
}[] = [
	{
		name: 'revokeGrant',
		run: (store, grant) => store.revokeGrant(grant.id, at(2_000)),
	},
	{
		name: 'revokeUserGrants',
		run: (store, grant) => store.revokeUserGrants(grant.userId, at(2_000)),
	},
	{
		name: 'revokeClientGrants',
		run: (store, grant) =>
			store.revokeClientGrants?.(grant.clientId, at(2_000)),
	},
];

export const deviceRevokeCases: readonly OAuthStoreCase[] = [
	{
		id: 'device.revokeSpendsApproval',
		group: 'device',
		name: 'revokeGrant, revokeUserGrants and revokeClientGrants spend an approved, unconsumed authorization: after a re-consent re-opens the grant, its poll is not approved, and the new approval is',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			for (const [n, revoke] of REVOKES.entries()) {
				if (n === 2 && store.revokeClientGrants === undefined) continue;
				const grant = grantOf({
					id: mintId(T0 + n),
					userId: mintId(T0 + n),
					clientId: `client-${n}`,
				});
				const first = deviceOf({
					deviceCodeHash: hashOf(`device-a-${n}`),
					userCodeHash: hashOf(`user-a-${n}`),
					clientId: grant.clientId,
				});
				const second = deviceOf({
					deviceCodeHash: hashOf(`device-b-${n}`),
					userCodeHash: hashOf(`user-b-${n}`),
					clientId: grant.clientId,
				});
				const approval = approvalOf({
					userId: grant.userId,
					grantId: grant.id,
				});
				await store.upsertGrant(grant);
				await device.insertDeviceAuthorization(first);
				await device.decideDeviceAuthorization(
					first.userCodeHash,
					approval,
					at(500),
				);

				await revoke.run(store, grant);

				// A re-consent re-opens the grant (same id) and approves a second code.
				await store.upsertGrant({ ...grant, updatedAt: at(3_000) });
				await device.insertDeviceAuthorization(second);
				await device.decideDeviceAuthorization(
					second.userCodeHash,
					approval,
					at(3_000),
				);
				const poll = (record: typeof first) =>
					device.pollDeviceAuthorization(record.deviceCodeHash, at(20_000), {
						clientId: record.clientId,
						resource: null,
					});
				const spent = await poll(first);
				ok(
					spent.status !== 'approved',
					`${revoke.name} must spend the approval given before it: its poll answered approved`,
				);
				equal(
					spent.status,
					'replayed',
					`${revoke.name}: the spent approval answers replayed`,
				);
				ok(
					(await poll(second)).status === 'approved',
					`${revoke.name}: the approval given after the re-consent is untouched`,
				);
			}
		},
	},
];
