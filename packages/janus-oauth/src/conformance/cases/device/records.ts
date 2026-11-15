import { mintId } from '@softistx/janus';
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

export const deviceRecordCases: readonly OAuthStoreCase[] = [
	{
		id: 'device.roundTrip',
		group: 'device',
		name: 'stores a device authorization and answers it verbatim by user code; an unknown user code is null',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf({ scopes: ['read', 'ｗrite ÿ'] });
			equal(await device.insertDeviceAuthorization(record), true, 'inserted');
			equal(
				await device.findDeviceAuthorization(record.userCodeHash),
				record,
				'findDeviceAuthorization answers the record as written',
			);
			equal(
				await device.findDeviceAuthorization(hashOf('nobody')),
				null,
				'an unknown user code is null',
			);
		},
	},
	{
		id: 'device.duplicateUserCode',
		group: 'device',
		name: 'answers false and writes nothing when the user code or the device code is already held',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const first = deviceOf();
			await device.insertDeviceAuthorization(first);
			equal(
				await device.insertDeviceAuthorization(
					deviceOf({ deviceCodeHash: hashOf('device-2'), clientId: 'other' }),
				),
				false,
				'same user code, another device code',
			);
			equal(
				await device.insertDeviceAuthorization(
					deviceOf({ userCodeHash: hashOf('user-2'), clientId: 'other' }),
				),
				false,
				'same device code, another user code',
			);
			equal(
				await device.findDeviceAuthorization(first.userCodeHash),
				first,
				'the first record is untouched',
			);
			equal(
				await device.findDeviceAuthorization(hashOf('user-2')),
				null,
				'nothing was written for the refused one',
			);
		},
	},
	{
		id: 'device.deleteUserGrants',
		group: 'device',
		name: "deleteUserGrants removes the user's device authorizations, and only theirs",
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const mine = deviceOf();
			const theirs = deviceOf({
				deviceCodeHash: hashOf('device-2'),
				userCodeHash: hashOf('user-2'),
			});
			const grant = grantOf();
			await store.upsertGrant(grant);
			await device.insertDeviceAuthorization(mine);
			await device.insertDeviceAuthorization(theirs);
			await device.decideDeviceAuthorization(
				mine.userCodeHash,
				approvalOf({ userId: grant.userId, grantId: grant.id }),
				at(0),
			);
			await device.decideDeviceAuthorization(
				theirs.userCodeHash,
				approvalOf({ userId: mintId(T0 + 1), grantId: mintId(T0 + 1) }),
				at(0),
			);
			await store.deleteUserGrants(grant.userId);
			equal(
				await device.findDeviceAuthorization(mine.userCodeHash),
				null,
				'the deleted user has none',
			);
			ok(
				(await device.findDeviceAuthorization(theirs.userCodeHash)) !== null,
				"another user's record stays",
			);
			equal(
				(
					await device.pollDeviceAuthorization(mine.deviceCodeHash, at(1), {
						clientId: mine.clientId,
						resource: null,
					})
				).status,
				'absent',
				'its device code is gone too',
			);
		},
	},
];
