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
	RESOURCE,
	T0,
} from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

/** The four revokes that spend an approval, each by what it names. */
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
	{
		name: 'revokeGrantsByResource',
		run: (store) =>
			store.revokeGrantsByResource({ equals: RESOURCE }, at(2_000)),
	},
];

export const deviceRevokeCases: readonly OAuthStoreCase[] = [
	{
		id: 'device.revokeSpendsApproval',
		group: 'device',
		name: 'revokeGrant, revokeUserGrants, revokeClientGrants and revokeGrantsByResource spend an approved, unconsumed authorization: after a re-consent re-opens the grant, its poll is not approved, and the new approval is',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			for (const [n, revoke] of REVOKES.entries()) {
				if (revoke.name === 'revokeClientGrants' && !store.revokeClientGrants)
					continue;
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
					'denied',
					`${revoke.name}: the spent approval answers denied, never replayed (a replay would revoke the re-opened grant)`,
				);
				ok(
					(await poll(second)).status === 'approved',
					`${revoke.name}: the approval given after the re-consent is untouched`,
				);
			}
		},
	},
	{
		id: 'device.revokeUserSpendsUnderRevokedGrant',
		group: 'device',
		name: 'revokeUserGrants spends every approval of the user, also one that sits under a grant already revoked',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const grant = grantOf();
			const record = deviceOf();
			await store.upsertGrant(grant);
			await store.revokeGrant(grant.id, at(1_000));
			await device.insertDeviceAuthorization(record);
			await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf({ userId: grant.userId, grantId: grant.id }),
				at(1_500),
			);
			await store.revokeUserGrants(grant.userId, at(2_000));
			const polled = await device.pollDeviceAuthorization(
				record.deviceCodeHash,
				at(20_000),
				{ clientId: record.clientId, resource: null },
			);
			equal(
				polled.status,
				'denied',
				'revokeUserGrants must spend an approval whose grant was revoked before',
			);
		},
	},
	{
		id: 'device.revokeSpare',
		group: 'device',
		name: "revokeGrant with spare leaves that one approval and spends the grant's other approvals",
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const grant = grantOf();
			const kept = deviceOf({
				deviceCodeHash: hashOf('device-kept'),
				userCodeHash: hashOf('user-kept'),
			});
			const other = deviceOf({
				deviceCodeHash: hashOf('device-other'),
				userCodeHash: hashOf('user-other'),
			});
			await store.upsertGrant(grant);
			const approval = approvalOf({ userId: grant.userId, grantId: grant.id });
			for (const record of [kept, other]) {
				await device.insertDeviceAuthorization(record);
				await device.decideDeviceAuthorization(
					record.userCodeHash,
					approval,
					at(500),
				);
			}
			await store.revokeGrant(grant.id, at(2_000), {
				spare: kept.userCodeHash,
			});
			const poll = (record: typeof kept) =>
				device.pollDeviceAuthorization(record.deviceCodeHash, at(20_000), {
					clientId: record.clientId,
					resource: null,
				});
			equal(
				(await poll(other)).status,
				'denied',
				'the other approval is spent',
			);
			equal((await poll(kept)).status, 'approved', 'the spared approval stays');
			ok(
				(await store.findGrant(grant.id))?.revokedAt !== null,
				'the grant is revoked all the same',
			);
		},
	},
	{
		id: 'device.revokeDryRun',
		group: 'device',
		name: 'revokeGrantsByResource with dryRun spends nothing: an approved authorization still polls approved',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const grant = grantOf();
			const record = deviceOf();
			await store.upsertGrant(grant);
			await device.insertDeviceAuthorization(record);
			await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf({ userId: grant.userId, grantId: grant.id }),
				at(500),
			);
			await store.revokeGrantsByResource({ equals: RESOURCE }, at(2_000), {
				dryRun: true,
			});
			const polled = await device.pollDeviceAuthorization(
				record.deviceCodeHash,
				at(20_000),
				{ clientId: record.clientId, resource: null },
			);
			equal(
				polled.status,
				'approved',
				'a dry run must write nothing: the approval is still held',
			);
		},
	},
];
