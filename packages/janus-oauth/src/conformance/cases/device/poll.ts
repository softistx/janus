import { equal, ok } from '../../assert';
import {
	approvalOf,
	at,
	deviceOf,
	deviceStoreOf,
	hashOf,
} from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

/** The poll's `expect` for the record's own client, any resource. */
const mine = (record: { readonly clientId: string }) => ({
	clientId: record.clientId,
	resource: null,
});

export const devicePollCases: readonly OAuthStoreCase[] = [
	{
		id: 'device.pollPending',
		group: 'device',
		name: 'polls pending, then slows down by 5 s each time it is polled too fast, persisting the interval and the poll time',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf();
			await device.insertDeviceAuthorization(record);
			const poll = (ms: number) =>
				device.pollDeviceAuthorization(
					record.deviceCodeHash,
					at(ms),
					mine(record),
				);
			equal(await poll(1_000), { status: 'pending' }, 'the first poll');
			equal(
				await poll(2_000),
				{ status: 'slow_down', intervalMs: 10_000 },
				'too fast: slow_down, +5 s',
			);
			const stored = await device.findDeviceAuthorization(record.userCodeHash);
			equal(stored?.intervalMs, 10_000, 'the interval is persisted');
			equal(stored?.lastPolledAt, at(2_000), 'a slow_down stamps the poll');
			equal(
				await poll(11_999),
				{ status: 'slow_down', intervalMs: 15_000 },
				'one ms short of the interval: slow_down again',
			);
			equal(
				await poll(11_999 + 15_000),
				{ status: 'pending' },
				'a full interval later: pending',
			);
			equal(
				(await device.findDeviceAuthorization(record.userCodeHash))
					?.lastPolledAt,
				at(11_999 + 15_000),
				'a pending poll stamps lastPolledAt',
			);
		},
	},
	{
		id: 'device.pollApprovedOnce',
		group: 'device',
		name: 'answers an approval once, with the record as stored, then replayed — even after it lapsed',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf();
			await device.insertDeviceAuthorization(record);
			const decided = await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf(),
				at(500),
			);
			const poll = (ms: number) =>
				device.pollDeviceAuthorization(
					record.deviceCodeHash,
					at(ms),
					mine(record),
				);
			const first = await poll(1_000);
			ok(first.status === 'approved', 'the first poll is approved');
			equal(
				first.status === 'approved' ? first.authorization : null,
				{ ...decided, lastPolledAt: null, consumedAt: null },
				'the record as it was stored',
			);
			const second = await poll(20_000);
			ok(second.status === 'replayed', 'the second poll is a replay');
			equal(
				second.status === 'replayed' ? second.authorization.grantId : null,
				decided?.grantId,
				'a replay carries the grant to revoke',
			);
			equal(
				(await poll(11 * 60_000)).status,
				'replayed',
				'replayed after expiry too',
			);
		},
	},
	{
		id: 'device.pollConcurrent',
		group: 'device',
		name: 'of concurrent polls on an approved authorization, exactly one answers approved',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf();
			await device.insertDeviceAuthorization(record);
			await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf(),
				at(500),
			);
			const results = await Promise.all(
				Array.from({ length: 8 }, () =>
					device.pollDeviceAuthorization(
						record.deviceCodeHash,
						at(10_000),
						mine(record),
					),
				),
			);
			equal(
				results.filter((one) => one.status === 'approved').length,
				1,
				'concurrent polls: exactly one approved',
			);
		},
	},
	{
		id: 'device.pollEnds',
		group: 'device',
		name: 'answers denied, expired and absent; a denial is not consumed',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const denied = deviceOf();
			const lapsing = deviceOf({
				deviceCodeHash: hashOf('device-2'),
				userCodeHash: hashOf('user-2'),
				expiresAt: at(5_000),
			});
			await device.insertDeviceAuthorization(denied);
			await device.insertDeviceAuthorization(lapsing);
			await device.decideDeviceAuthorization(
				denied.userCodeHash,
				{ status: 'denied' },
				at(500),
			);
			for (const ms of [1_000, 2_000]) {
				equal(
					await device.pollDeviceAuthorization(
						denied.deviceCodeHash,
						at(ms),
						mine(denied),
					),
					{ status: 'denied' },
					'denied, every time',
				);
			}
			equal(
				await device.pollDeviceAuthorization(
					lapsing.deviceCodeHash,
					at(4_999),
					mine(lapsing),
				),
				{ status: 'pending' },
				'one ms before expiry',
			);
			equal(
				await device.pollDeviceAuthorization(
					lapsing.deviceCodeHash,
					at(5_000),
					mine(lapsing),
				),
				{ status: 'expired' },
				'expiresAt <= now is expired',
			);
			equal(
				await device.pollDeviceAuthorization(
					hashOf('nobody'),
					at(0),
					mine(deviceOf()),
				),
				{ status: 'absent' },
				'an unknown device code is absent',
			);
		},
	},
	{
		id: 'device.pollForeign',
		group: 'device',
		name: 'answers absent, writing nothing, to a poll from another client or for another resource; the right client then collects the approval',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const record = deviceOf();
			await device.insertDeviceAuthorization(record);
			await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf(),
				at(500),
			);
			const before = await device.findDeviceAuthorization(record.userCodeHash);
			const foreign = [
				{ clientId: 'someone-else', resource: null },
				{ clientId: record.clientId, resource: `${record.resource}/other` },
			];
			for (const expect of foreign) {
				equal(
					await device.pollDeviceAuthorization(
						record.deviceCodeHash,
						at(1_000),
						expect,
					),
					{ status: 'absent' },
					'a foreign poll is absent',
				);
			}
			equal(
				await device.findDeviceAuthorization(record.userCodeHash),
				before,
				'a foreign poll writes nothing',
			);
			const right = await device.pollDeviceAuthorization(
				record.deviceCodeHash,
				at(1_000),
				{ clientId: record.clientId, resource: record.resource },
			);
			ok(right.status === 'approved', 'the right client still collects it');
		},
	},
];
