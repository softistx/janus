import { StoreConflict } from '../../../errors/janus-error';
import { equal, isOurs, rejects } from '../../assert';
import { at, userRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'users';

/**
 * The proof of a phone number, on a store that says it keeps it
 * (`users.phoneProof`): read back as written, kept by a patch that does not
 * name it, removed by one that names it `null` — and a number in E.164 is a
 * login like any other, found and unique per type.
 */
export const userPhoneCases: readonly ConformanceCase[] = [
	{
		id: 'users.phoneVerifiedAtSlot',
		group,
		name: 'keeps phoneVerifiedAt as written, keeps it when a patch does not name it, and removes it when one names it null',
		needs: 'phoneProof',
		async run({ stores }) {
			const proved = at('2026-01-02T00:00:00.000Z');
			const record = userRecord({ phoneVerifiedAt: proved });
			equal(
				await stores.users.insertUser(record),
				record,
				'insertUser should answer phoneVerifiedAt as written',
			);
			equal(
				(await stores.users.findUser(record.id))?.phoneVerifiedAt,
				proved,
				'findUser should read phoneVerifiedAt back',
			);

			const kept = await stores.users.updateUser(
				record.id,
				{ updatedAt: at('2026-02-01T00:00:00.000Z'), schemaVersion: '2' },
				0,
			);
			equal(
				kept.phoneVerifiedAt,
				proved,
				'updateUser not naming phoneVerifiedAt should keep it',
			);

			const later = at('2026-02-02T00:00:00.000Z');
			const replaced = await stores.users.updateUser(
				record.id,
				{ updatedAt: later, phoneVerifiedAt: later },
				1,
			);
			equal(
				replaced.phoneVerifiedAt,
				later,
				'updateUser naming phoneVerifiedAt should replace it',
			);

			const removed = await stores.users.updateUser(
				record.id,
				{ updatedAt: at('2026-02-03T00:00:00.000Z'), phoneVerifiedAt: null },
				2,
			);
			equal(
				'phoneVerifiedAt' in removed,
				false,
				'updateUser naming phoneVerifiedAt null should leave the record with none',
			);
			equal(
				'phoneVerifiedAt' in ((await stores.users.findUser(record.id)) ?? {}),
				false,
				'findUser after phoneVerifiedAt was removed should read none',
			);
		},
	},
	{
		id: 'users.phoneVerifiedAtAbsent',
		group,
		name: 'reads a user written without phoneVerifiedAt as having none',
		needs: 'phoneProof',
		async run({ stores }) {
			const record = userRecord();
			await stores.users.insertUser(record);
			equal(
				'phoneVerifiedAt' in ((await stores.users.findUser(record.id)) ?? {}),
				false,
				'findUser of a user written without phoneVerifiedAt',
			);
		},
	},
	{
		id: 'users.phoneLogin',
		group,
		name: 'finds a user by a phone number in E.164 among their logins, and refuses it to a second user of the type',
		async run({ stores }) {
			const phone = `+2376${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
			const record = userRecord({
				fields: { phone },
				logins: [phone],
			});
			await stores.users.insertUser(record);
			equal(
				(await stores.users.findUserByLogin('user', phone))?.id,
				record.id,
				'findUserByLogin with the phone number',
			);
			const second = userRecord({ fields: { phone }, logins: [phone] });
			const what = 'insertUser of a second user holding the same phone number';
			const refused = await rejects(stores.users.insertUser(second), what);
			isOurs(refused, StoreConflict, 'StoreConflict', what);
		},
	},
];
