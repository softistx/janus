import { mintId } from '../../../ids/id';
import { equal, isNull, ok } from '../../assert';
import { socialLinkRecord, socialLinksOf } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'socialLinks';
const needs = 'socialLinks';

/** What a deletion removes, and what it leaves. */
export const socialLinkDeletionCases: readonly ConformanceCase[] = [
	{
		id: 'socialLinks.deleteOwner',
		group,
		needs,
		name: 'deletes a link only for its owner: a wrong owner is false and keeps it, a repeat is false',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			const record = socialLinkRecord();
			await links.insertSocialLink(record);
			const { provider, accountId } = record;

			ok(
				(await links.deleteSocialLink(mintId(), provider, accountId)) === false,
				'deleteSocialLink by another user should answer false',
			);
			equal(
				await links.findSocialLink(provider, accountId),
				record,
				'deleteSocialLink by another user should keep the link',
			);
			ok(
				(await links.deleteSocialLink(record.userId, provider, accountId)) ===
					true,
				'deleteSocialLink by the owner should answer true',
			);
			isNull(
				await links.findSocialLink(provider, accountId),
				'findSocialLink after deleteSocialLink',
			);
			ok(
				(await links.deleteSocialLink(record.userId, provider, accountId)) ===
					false,
				'deleteSocialLink repeated should answer false',
			);
			ok(
				(await links.deleteSocialLink(
					record.userId,
					provider,
					`${accountId}-unknown`,
				)) === false,
				'deleteSocialLink of an unknown pair should answer false',
			);
		},
	},
	{
		id: 'socialLinks.deleteUser',
		group,
		needs,
		name: 'deletes every link of one user and counts them, 0 for a user with none, and leaves other users’ links',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			const userId = mintId();
			const own = [
				socialLinkRecord({ userId }),
				socialLinkRecord({ userId, provider: 'github' }),
				socialLinkRecord({ userId, provider: 'microsoft' }),
			];
			const stranger = socialLinkRecord();
			for (const record of [...own, stranger]) {
				await links.insertSocialLink(record);
			}

			equal(
				await links.deleteUserSocialLinks(userId),
				3,
				'deleteUserSocialLinks should answer how many it deleted',
			);
			for (const record of own) {
				isNull(
					await links.findSocialLink(record.provider, record.accountId),
					'findSocialLink after deleteUserSocialLinks',
				);
			}
			equal(
				await links.findSocialLink(stranger.provider, stranger.accountId),
				stranger,
				'deleteUserSocialLinks should not touch another user',
			);
			equal(
				await links.deleteUserSocialLinks(userId),
				0,
				'deleteUserSocialLinks for a user with none answers 0, not a failure',
			);
		},
	},
];
