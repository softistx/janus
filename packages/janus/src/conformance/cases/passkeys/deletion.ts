import { mintId } from '../../../ids/id';
import { equal, isNull, ok } from '../../assert';
import { passkeyRecord, passkeysOf } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'passkeys';
const needs = 'passkeys';

/** What a rename and a deletion change, and what they leave. */
export const passkeyDeletionCases: readonly ConformanceCase[] = [
	{
		id: 'passkeys.renameOwner',
		group,
		needs,
		name: 'renames a passkey only for its owner: true and the name changed, false for another user or an unknown credential',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const record = passkeyRecord({ counter: 3 });
			await passkeys.insertPasskey(record);
			const { userId, credentialId } = record;

			ok(
				(await passkeys.renamePasskey(mintId(), credentialId, 'Stolen')) ===
					false,
				'renamePasskey by another user should answer false',
			);
			equal(
				await passkeys.findPasskey(credentialId),
				record,
				'renamePasskey by another user should keep the name',
			);
			ok(
				(await passkeys.renamePasskey(userId, credentialId, 'Phone 😀')) ===
					true,
				'renamePasskey by the owner should answer true',
			);
			equal(
				await passkeys.findPasskey(credentialId),
				{ ...record, name: 'Phone 😀' },
				'renamePasskey should change the name and nothing else',
			);
			ok(
				(await passkeys.renamePasskey(userId, `${credentialId}-x`, 'Y')) ===
					false,
				'renamePasskey of an unknown credential should answer false',
			);
		},
	},
	{
		id: 'passkeys.deleteOwner',
		group,
		needs,
		name: 'deletes a passkey only for its owner: a wrong owner is false and keeps it, a repeat is false',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const record = passkeyRecord();
			await passkeys.insertPasskey(record);
			const { userId, credentialId } = record;

			ok(
				(await passkeys.deletePasskey(mintId(), credentialId)) === false,
				'deletePasskey by another user should answer false',
			);
			equal(
				await passkeys.findPasskey(credentialId),
				record,
				'deletePasskey by another user should keep the passkey',
			);
			ok(
				(await passkeys.deletePasskey(userId, credentialId)) === true,
				'deletePasskey by the owner should answer true',
			);
			isNull(
				await passkeys.findPasskey(credentialId),
				'findPasskey after deletePasskey',
			);
			ok(
				(await passkeys.deletePasskey(userId, credentialId)) === false,
				'deletePasskey repeated should answer false',
			);
			ok(
				(await passkeys.deletePasskey(userId, `${credentialId}-x`)) === false,
				'deletePasskey of an unknown credential should answer false',
			);
		},
	},
	{
		id: 'passkeys.deleteUser',
		group,
		needs,
		name: 'deletes every passkey of one user and counts them, 0 for a user with none, and leaves other users’ passkeys',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const userId = mintId();
			const own = [
				passkeyRecord({ userId }),
				passkeyRecord({ userId }),
				passkeyRecord({ userId }),
			];
			const stranger = passkeyRecord();
			for (const record of [...own, stranger]) {
				await passkeys.insertPasskey(record);
			}

			equal(
				await passkeys.deleteUserPasskeys(userId),
				3,
				'deleteUserPasskeys should answer how many it deleted',
			);
			for (const record of own) {
				isNull(
					await passkeys.findPasskey(record.credentialId),
					'findPasskey after deleteUserPasskeys',
				);
			}
			equal(
				await passkeys.findPasskey(stranger.credentialId),
				stranger,
				'deleteUserPasskeys should not touch another user',
			);
			equal(
				await passkeys.deleteUserPasskeys(userId),
				0,
				'deleteUserPasskeys for a user with none answers 0, not a failure',
			);
		},
	},
];
