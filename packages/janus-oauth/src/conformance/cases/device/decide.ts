import { mintId } from '@softistx/janus';
import { equal, ok } from '../../assert';
import {
	approvalOf,
	at,
	deviceOf,
	deviceStoreOf,
	hashOf,
	T0,
} from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

export const deviceDecisionCases: readonly OAuthStoreCase[] = [
	{
		id: 'device.approve',
		group: 'device',
		name: 'an approval sets the user, grant, scopes and OpenID fields, and answers the record as it now is',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf();
			await device.insertDeviceAuthorization(record);
			const approval = approvalOf({
				scopes: ['read'],
				authTime: at(-500),
				amr: ['pwd', 'otp'],
				acr: 'mfa',
				sid: 'ses_1',
			});
			const decided = await device.decideDeviceAuthorization(
				record.userCodeHash,
				approval,
				at(1_000),
			);
			equal(
				decided,
				{
					...record,
					status: 'approved',
					userId: (approval as { userId: string }).userId,
					grantId: (approval as { grantId: string }).grantId,
					scopes: ['read'],
					authTime: at(-500),
					amr: ['pwd', 'otp'],
					acr: 'mfa',
					sid: 'ses_1',
				},
				'the decided record',
			);
			equal(
				await device.findDeviceAuthorization(record.userCodeHash),
				decided,
				'a read agrees',
			);
		},
	},
	{
		id: 'device.deny',
		group: 'device',
		name: 'a denial sets the status and nothing else',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf();
			await device.insertDeviceAuthorization(record);
			const decided = await device.decideDeviceAuthorization(
				record.userCodeHash,
				{ status: 'denied' },
				at(1_000),
			);
			equal(decided, { ...record, status: 'denied' }, 'the denied record');
		},
	},
	{
		id: 'device.decideOnce',
		group: 'device',
		name: 'decides once: a decided, lapsed or unknown authorization answers null and changes nothing',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf();
			await device.insertDeviceAuthorization(record);
			const first = await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf(),
				at(1_000),
			);
			ok(first !== null, 'the first decision lands');
			equal(
				await device.decideDeviceAuthorization(
					record.userCodeHash,
					{ status: 'denied' },
					at(2_000),
				),
				null,
				'a second decision is null',
			);
			equal(
				await device.findDeviceAuthorization(record.userCodeHash),
				first,
				'the first decision stands',
			);
			equal(
				await device.decideDeviceAuthorization(
					hashOf('nobody'),
					approvalOf(),
					at(0),
				),
				null,
				'an unknown user code is null',
			);
			const lapsed = deviceOf({
				deviceCodeHash: hashOf('device-2'),
				userCodeHash: hashOf('user-2'),
				expiresAt: at(5_000),
			});
			await device.insertDeviceAuthorization(lapsed);
			equal(
				await device.decideDeviceAuthorization(
					lapsed.userCodeHash,
					approvalOf(),
					at(5_000),
				),
				null,
				'expiresAt <= now is lapsed',
			);
			equal(
				(await device.findDeviceAuthorization(lapsed.userCodeHash))?.status,
				'pending',
				'a lapsed one stays pending',
			);
		},
	},
	{
		id: 'device.decideConcurrent',
		group: 'device',
		name: 'of concurrent decisions on one authorization, exactly one answers the record',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf();
			await device.insertDeviceAuthorization(record);
			const results = await Promise.all(
				Array.from({ length: 8 }, (_, n) =>
					device.decideDeviceAuthorization(
						record.userCodeHash,
						n % 2 === 0
							? approvalOf({ grantId: mintId(T0 + n) })
							: { status: 'denied' },
						at(1_000),
					),
				),
			);
			const winners = results.filter((one) => one !== null);
			equal(winners.length, 1, 'concurrent decisions: exactly one wins');
			equal(
				await device.findDeviceAuthorization(record.userCodeHash),
				winners[0],
				'the stored record is the winner, not a mix of the decisions',
			);
		},
	},
];
