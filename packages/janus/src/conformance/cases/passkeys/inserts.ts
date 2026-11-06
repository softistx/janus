import { mintId } from '../../../ids/id';
import { equal, ok } from '../../assert';
import { passkeyRecord, passkeysOf } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'passkeys';
const needs = 'passkeys';

/** Insert-if-absent: the credential id is unique, and the loser is answered the holder. */
export const passkeyInsertCases: readonly ConformanceCase[] = [
	{
		id: 'passkeys.insertIdempotent',
		group,
		needs,
		name: 'answers the stored record when the same user inserts the same credential again, and writes nothing',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const first = passkeyRecord();
			await passkeys.insertPasskey(first);

			const again = { ...first, name: 'Changed', counter: 9 };
			equal(
				await passkeys.insertPasskey(again),
				first,
				'insertPasskey of a credential its user already holds should answer the stored record, not the new one',
			);
			equal(
				await passkeys.findPasskey(first.credentialId),
				first,
				'insertPasskey of a credential already held should not write',
			);
		},
	},
	{
		id: 'passkeys.insertTaken',
		group,
		needs,
		name: 'answers the holder’s record, and writes nothing, when another user inserts a held credential',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const holder = passkeyRecord();
			await passkeys.insertPasskey(holder);
			const rival = passkeyRecord({
				credentialId: holder.credentialId,
				userId: mintId(),
			});

			equal(
				await passkeys.insertPasskey(rival),
				holder,
				'insertPasskey of another user’s credential should answer the holder’s record: the core compares userId to learn it lost',
			);
			equal(
				await passkeys.findPasskey(holder.credentialId),
				holder,
				'insertPasskey of another user’s credential should not replace the holder',
			);
			equal(
				await passkeys.listUserPasskeys(rival.userId),
				[],
				'insertPasskey of another user’s credential should leave the rival with no passkey',
			);
		},
	},
	{
		id: 'passkeys.insertConcurrent',
		group,
		needs,
		name: 'stores one record when twenty users insert one credential at once, and answers all of them that record',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const base = passkeyRecord();
			const attempts = Array.from({ length: 20 }, () => ({
				...base,
				userId: mintId(),
			}));

			const answers = await Promise.all(
				attempts.map((record) => passkeys.insertPasskey(record)),
			);

			const stored = await passkeys.findPasskey(base.credentialId);
			ok(
				stored !== null && attempts.some((a) => a.userId === stored.userId),
				'one of the twenty inserts should be the stored record',
			);
			for (const answer of answers) {
				equal(
					answer,
					stored,
					'every concurrent insertPasskey should answer the one stored record: a unique key, never a read then a write',
				);
			}

			let held = 0;
			for (const record of attempts) {
				held += (await passkeys.listUserPasskeys(record.userId)).length;
			}
			equal(held, 1, 'exactly one of the twenty users should hold the passkey');
		},
	},
];
