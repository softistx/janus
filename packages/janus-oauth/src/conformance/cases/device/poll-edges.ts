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

/** The edges of a poll: what it must not consume, and what it must not write. */
export const devicePollEdgeCases: readonly OAuthStoreCase[] = [
	{
		id: 'device.pollApprovedTooFast',
		group: 'device',
		name: 'an approved authorization polled before the interval answers slow_down and stays unconsumed; a full interval later it is handed over',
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
			await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf(),
				at(1_500),
			);
			equal(
				await poll(2_000),
				{ status: 'slow_down', intervalMs: 10_000 },
				'approved but polled too fast: slow_down, +5 s',
			);
			const stored = await device.findDeviceAuthorization(record.userCodeHash);
			equal(stored?.consumedAt, null, 'a slow_down hands nothing over');
			equal(stored?.status, 'approved', 'the approval stands');
			ok(
				(await poll(12_000)).status === 'approved',
				'a full interval later the approval is handed over',
			);
		},
	},
	{
		id: 'device.pollForeignConsumed',
		group: 'device',
		name: 'answers absent, writing nothing, to a foreign poll of a handed-over authorization: a stranger is never told it was replayed',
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
			const first = await device.pollDeviceAuthorization(
				record.deviceCodeHash,
				at(1_000),
				mine(record),
			);
			ok(first.status === 'approved', 'the owner collects it');
			const before = await device.findDeviceAuthorization(record.userCodeHash);
			for (const expect of [
				{ clientId: 'someone-else', resource: null },
				{ clientId: record.clientId, resource: `${record.resource}/other` },
			]) {
				equal(
					await device.pollDeviceAuthorization(
						record.deviceCodeHash,
						at(20_000),
						expect,
					),
					{ status: 'absent' },
					'a foreign poll of a consumed record is absent, not replayed',
				);
			}
			equal(
				await device.findDeviceAuthorization(record.userCodeHash),
				before,
				'a foreign poll writes nothing',
			);
			equal(
				(
					await device.pollDeviceAuthorization(
						record.deviceCodeHash,
						at(30_000),
						mine(record),
					)
				).status,
				'replayed',
				'the owner still sees the replay',
			);
		},
	},
	{
		id: 'device.pollEndsWriteNothing',
		group: 'device',
		name: 'an expired or denied poll writes nothing: lastPolledAt and the interval are unchanged, and an approved lapsed record stays unconsumed',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const denied = deviceOf();
			const lapsed = deviceOf({
				deviceCodeHash: hashOf('device-2'),
				userCodeHash: hashOf('user-2'),
				expiresAt: at(5_000),
			});
			const approved = deviceOf({
				deviceCodeHash: hashOf('device-3'),
				userCodeHash: hashOf('user-3'),
				expiresAt: at(5_000),
			});
			for (const record of [denied, lapsed, approved]) {
				await device.insertDeviceAuthorization(record);
			}
			await device.decideDeviceAuthorization(
				denied.userCodeHash,
				{ status: 'denied' },
				at(500),
			);
			await device.decideDeviceAuthorization(
				approved.userCodeHash,
				approvalOf(),
				at(500),
			);
			const states = async () => [
				await device.findDeviceAuthorization(denied.userCodeHash),
				await device.findDeviceAuthorization(lapsed.userCodeHash),
				await device.findDeviceAuthorization(approved.userCodeHash),
			];
			const before = await states();
			const answers = await Promise.all([
				device.pollDeviceAuthorization(
					denied.deviceCodeHash,
					at(6_000),
					mine(denied),
				),
				device.pollDeviceAuthorization(
					lapsed.deviceCodeHash,
					at(6_000),
					mine(lapsed),
				),
				device.pollDeviceAuthorization(
					approved.deviceCodeHash,
					at(6_000),
					mine(approved),
				),
			]);
			equal(
				answers.map((one) => one.status),
				['denied', 'expired', 'expired'],
				'denied, expired, and expired although approved',
			);
			equal(await states(), before, 'none of them wrote anything');
		},
	},
	{
		id: 'device.insertLapsedDuplicate',
		group: 'device',
		name: 'answers false, writing nothing, for a user code or a device code held by a lapsed record the store still keeps',
		needs: 'device',
		async run({ store }) {
			const device = deviceStoreOf(store);
			const lapsed = deviceOf({ expiresAt: at(-1) });
			equal(await device.insertDeviceAuthorization(lapsed), true, 'inserted');
			equal(
				await device.insertDeviceAuthorization(
					deviceOf({ deviceCodeHash: hashOf('device-2') }),
				),
				false,
				'its user code is still held',
			);
			equal(
				await device.insertDeviceAuthorization(
					deviceOf({ userCodeHash: hashOf('user-2') }),
				),
				false,
				'its device code is still held',
			);
			equal(
				await device.findDeviceAuthorization(lapsed.userCodeHash),
				lapsed,
				'the lapsed record is untouched',
			);
		},
	},
];
