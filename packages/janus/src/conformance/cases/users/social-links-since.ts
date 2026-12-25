import { equal } from '../../assert';
import { at, userRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

/**
 * `socialLinksSince`: read back as written, kept by a patch that does not name
 * it, set by one that does. Every store keeps it: one that drops it lets a
 * social link left by a failed delete sign in.
 */
export const userSocialLinksSinceCases: readonly ConformanceCase[] = [
	{
		id: 'users.socialLinksSinceSlot',
		group: 'users',
		name: 'keeps socialLinksSince as written, sets it through a patch, and keeps it when a patch does not name it',
		async run({ stores }) {
			const since = at('2126-01-02T00:00:00.123Z');
			const record = userRecord({ socialLinksSince: since });
			equal(
				await stores.users.insertUser(record),
				record,
				'insertUser should answer socialLinksSince as written',
			);
			equal(
				(await stores.users.findUser(record.id))?.socialLinksSince,
				since,
				'findUser should read socialLinksSince back',
			);

			const kept = await stores.users.updateUser(
				record.id,
				{ updatedAt: at('2126-02-01T00:00:00.000Z'), schemaVersion: '2' },
				0,
			);
			equal(
				kept.socialLinksSince,
				since,
				'updateUser not naming socialLinksSince should keep it',
			);

			const plain = userRecord();
			await stores.users.insertUser(plain);
			equal(
				(await stores.users.findUser(plain.id))?.socialLinksSince,
				undefined,
				'a user written without socialLinksSince should read without it',
			);
			const later = at('2126-02-02T00:00:00.456Z');
			await stores.users.updateUser(
				plain.id,
				{ updatedAt: later, socialLinksSince: later },
				0,
			);
			equal(
				(await stores.users.findUser(plain.id))?.socialLinksSince,
				later,
				'findUser should read the socialLinksSince a patch set',
			);
		},
	},
];
