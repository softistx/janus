import { mintId } from '@softistx/janus';
import { equal } from '../../assert';
import {
	approvalOf,
	at,
	codeOf,
	deviceOf,
	deviceStoreOf,
	hashOf,
	T0,
} from '../../fixtures';
import type { OAuthStoreCase } from '../../types';
import { group, POLL } from './undo-match';
import { undoStoreOf } from './undo-store';

export const grantUndoWithdrawCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.undo.withdrawCode',
		group,
		name: 'withdrawApproval deletes an unconsumed code of the grant: it can be spent no more',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const code = codeOf();
			await undo.insertOAuthCode(code);
			const by = { codeHash: code.codeHash };

			equal(
				await undo.withdrawApproval(by, code.grantId, at(0)),
				'withdrawn',
				'withdrawApproval of an unconsumed code',
			);
			equal(
				(await undo.consumeOAuthCode(code.codeHash, at(0))).status,
				'absent',
				'a spend after it',
			);
			equal(
				await undo.withdrawApproval(by, code.grantId, at(0)),
				'absent',
				'withdrawApproval again',
			);
		},
	},
	{
		id: 'grants.undo.withdrawSpentCode',
		group,
		name: 'withdrawApproval answers spent for a consumed code and keeps it: a replay is still told',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const code = codeOf();
			await undo.insertOAuthCode(code);
			await undo.consumeOAuthCode(code.codeHash, at(0));

			equal(
				await undo.withdrawApproval(
					{ codeHash: code.codeHash },
					code.grantId,
					at(1),
				),
				'spent',
				'withdrawApproval of a consumed code',
			);
			equal(
				(await undo.consumeOAuthCode(code.codeHash, at(2))).status,
				'replayed',
				'a second spend',
			);
		},
	},
	{
		id: 'grants.undo.withdrawOtherGrant',
		group,
		name: 'withdrawApproval leaves alone the code of another grant, and answers absent',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const code = codeOf();
			await undo.insertOAuthCode(code);

			equal(
				await undo.withdrawApproval(
					{ codeHash: code.codeHash },
					mintId(T0 + 1),
					at(0),
				),
				'absent',
				'withdrawApproval naming another grant',
			);
			equal(
				await undo.withdrawApproval(
					{ codeHash: hashOf('unknown') },
					code.grantId,
					at(0),
				),
				'absent',
				'withdrawApproval of an unknown code',
			);
			equal(
				(await undo.consumeOAuthCode(code.codeHash, at(0))).status,
				'consumed',
				'the code is still spendable',
			);
		},
	},
	{
		id: 'grants.undo.withdrawRace',
		group,
		name: 'a code is never both withdrawn and consumed by concurrent calls',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			for (let one = 0; one < 8; one++) {
				const code = codeOf({ codeHash: hashOf(`raced-${one}`) });
				await undo.insertOAuthCode(code);
				const spend = () => undo.consumeOAuthCode(code.codeHash, at(0));
				const withdraw = () =>
					undo.withdrawApproval(
						{ codeHash: code.codeHash },
						code.grantId,
						at(0),
					);
				const [spent, withdrawn] =
					one % 2 === 0
						? await Promise.all([spend(), withdraw()])
						: await Promise.all([withdraw(), spend()]).then(
								([second, first]) => [first, second] as const,
							);
				equal(
					[spent.status === 'consumed', withdrawn === 'withdrawn'].filter(
						(won) => won,
					).length,
					1,
					`exactly one of the spend (${spent.status}) and the withdrawal (${withdrawn}) wins`,
				);
			}
		},
	},
	{
		id: 'grants.undo.withdrawDevice',
		group,
		name: 'withdrawApproval denies an approved, unconsumed device authorization of the grant',
		needs: 'device',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const device = deviceStoreOf(store);
			const record = deviceOf();
			const grantId = mintId(T0);
			const by = { deviceCodeHash: record.deviceCodeHash };
			await device.insertDeviceAuthorization(record);

			equal(
				await undo.withdrawApproval(by, grantId, at(0)),
				'absent',
				'withdrawApproval of a pending authorization',
			);
			await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf({ grantId }),
				at(1),
			);
			equal(
				await undo.withdrawApproval(by, mintId(T0 + 1), at(2)),
				'absent',
				'withdrawApproval naming another grant',
			);
			for (const call of ['first', 'second']) {
				equal(
					await undo.withdrawApproval(by, grantId, at(2)),
					'withdrawn',
					`the ${call} withdrawApproval of the approved authorization`,
				);
			}
			equal(
				(await device.pollDeviceAuthorization(by.deviceCodeHash, at(3), POLL))
					.status,
				'denied',
				'a poll after it',
			);
		},
	},
	{
		id: 'grants.undo.withdrawUnwithdrawable',
		group,
		name: 'withdrawApproval never answers absent for a record of the grant it did not withdraw',
		needs: 'device',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const grantId = mintId(T0);
			const record = deviceOf({ grantId });
			await deviceStoreOf(store).insertDeviceAuthorization(record);

			equal(
				await undo.withdrawApproval(
					{ deviceCodeHash: record.deviceCodeHash },
					grantId,
					at(0),
				),
				'spent',
				'withdrawApproval of a pending authorization that names the grant',
			);
		},
	},
	{
		id: 'grants.undo.withdrawSpentDevice',
		group,
		name: 'withdrawApproval answers spent for a device authorization already handed over',
		needs: 'device',
		async run({ store }) {
			const undo = undoStoreOf(store);
			if (undo === null) return;
			const device = deviceStoreOf(store);
			const record = deviceOf();
			const grantId = mintId(T0);
			await device.insertDeviceAuthorization(record);
			await device.decideDeviceAuthorization(
				record.userCodeHash,
				approvalOf({ grantId }),
				at(1),
			);
			await device.pollDeviceAuthorization(record.deviceCodeHash, at(2), POLL);

			equal(
				await undo.withdrawApproval(
					{ deviceCodeHash: record.deviceCodeHash },
					grantId,
					at(3),
				),
				'spent',
				'withdrawApproval of a consumed authorization',
			);
			equal(
				(
					await device.pollDeviceAuthorization(
						record.deviceCodeHash,
						at(10_000),
						POLL,
					)
				).status,
				'replayed',
				'a later poll',
			);
		},
	},
];
