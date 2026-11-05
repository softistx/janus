import { mintId } from '../../../ids/id';
import { equal, ok } from '../../assert';
import { socialLinkRecord, socialLinksOf } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'socialLinks';
const needs = 'socialLinks';

/** Insert-if-absent: the pair is unique, and the loser is answered the holder. */
export const socialLinkInsertCases: readonly ConformanceCase[] = [
	{
		id: 'socialLinks.insertIdempotent',
		group,
		needs,
		name: 'answers the stored record when the same user inserts the same pair again, and writes nothing',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			const first = socialLinkRecord();
			await links.insertSocialLink(first);

			const again = {
				...first,
				email: 'changed@example.test',
				createdAt: new Date('2027-01-01T00:00:00.000Z'),
			};
			equal(
				await links.insertSocialLink(again),
				first,
				'insertSocialLink of a pair its user already holds should answer the stored record, not the new one',
			);
			equal(
				await links.findSocialLink(first.provider, first.accountId),
				first,
				'insertSocialLink of a pair already held should not write',
			);
		},
	},
	{
		id: 'socialLinks.insertTaken',
		group,
		needs,
		name: 'answers the holder’s record, and writes nothing, when another user inserts a linked pair',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			const holder = socialLinkRecord();
			await links.insertSocialLink(holder);
			const rival = socialLinkRecord({
				provider: holder.provider,
				accountId: holder.accountId,
				userId: mintId(),
			});

			equal(
				await links.insertSocialLink(rival),
				holder,
				'insertSocialLink of another user’s pair should answer the holder’s record: the core compares userId to learn it lost',
			);
			equal(
				await links.findSocialLink(holder.provider, holder.accountId),
				holder,
				'insertSocialLink of another user’s pair should not replace the holder',
			);
			equal(
				await links.listUserSocialLinks(rival.userId),
				[],
				'insertSocialLink of another user’s pair should leave the rival with no link',
			);
		},
	},
	{
		id: 'socialLinks.insertConcurrent',
		group,
		needs,
		name: 'stores one record when twenty users insert one pair at once, and answers all of them that record',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			const base = socialLinkRecord();
			const attempts = Array.from({ length: 20 }, () => ({
				...base,
				userId: mintId(),
			}));

			const answers = await Promise.all(
				attempts.map((record) => links.insertSocialLink(record)),
			);

			const stored = await links.findSocialLink(base.provider, base.accountId);
			ok(
				stored !== null && attempts.some((a) => a.userId === stored.userId),
				'one of the twenty inserts should be the stored record',
			);
			for (const answer of answers) {
				equal(
					answer,
					stored,
					'every concurrent insertSocialLink should answer the one stored record: a unique key, never a read then a write',
				);
			}

			let held = 0;
			for (const record of attempts) {
				held += (await links.listUserSocialLinks(record.userId)).length;
			}
			equal(held, 1, 'exactly one of the twenty users should hold the link');
		},
	},
];
