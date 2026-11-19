import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { socialLinkRecord, socialLinksOf } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'socialLinks';
const needs = 'socialLinks';

/** What a link's reads answer: the record verbatim, nothing as `null` or `[]`. */
export const socialLinkReadCases: readonly ConformanceCase[] = [
	{
		id: 'socialLinks.findVerbatim',
		group,
		needs,
		name: 'answers a stored link verbatim by its pair, and null for an unknown pair',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			const record = socialLinkRecord({
				email: null,
				createdAt: new Date('2026-01-05T10:20:30.456Z'),
			});
			equal(
				await links.insertSocialLink(record),
				record,
				'insertSocialLink should answer the record as written: a null e-mail kept null, createdAt to the millisecond',
			);

			equal(
				await links.findSocialLink(record.provider, record.accountId),
				record,
				'findSocialLink should answer the stored record verbatim',
			);
			isNull(
				await links.findSocialLink(record.provider, `${record.accountId}-x`),
				'findSocialLink for an unknown accountId',
			);
			isNull(
				await links.findSocialLink('github', record.accountId),
				'findSocialLink for the same accountId under another provider',
			);
		},
	},
	{
		id: 'socialLinks.countByProvider',
		group,
		needs,
		name: 'counts the links of one provider (when the store counts), 0 for none, and follows a delete',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			if (links.countSocialLinks === undefined) return;
			const tag = mintId();
			const provider = `count-${tag}`;
			const first = socialLinkRecord({ provider, accountId: `a-${tag}` });
			const second = socialLinkRecord({
				provider,
				accountId: `b-${tag}`,
				userId: mintId(),
			});
			const other = socialLinkRecord({
				provider: `other-${tag}`,
				accountId: `a-${tag}`,
			});

			equal(
				await links.countSocialLinks(provider),
				0,
				'countSocialLinks of none',
			);
			await links.insertSocialLink(first);
			await links.insertSocialLink(second);
			await links.insertSocialLink(other);
			equal(
				await links.countSocialLinks(provider),
				2,
				'countSocialLinks of two',
			);
			equal(
				await links.countSocialLinks(provider.toUpperCase()),
				0,
				'countSocialLinks compares the provider case-sensitively',
			);
			await links.deleteSocialLink(first.userId, provider, first.accountId);
			equal(
				await links.countSocialLinks(provider),
				1,
				'countSocialLinks after a delete',
			);
		},
	},
	{
		id: 'socialLinks.bytesRoundTrip',
		group,
		needs,
		name: 'round-trips unicode, and compares provider and accountId case-sensitively',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			const tag = mintId();
			const lower = socialLinkRecord({ accountId: `abc-${tag}` });
			const upper = socialLinkRecord({
				accountId: `ABC-${tag}`,
				userId: mintId(),
			});
			const unicode = socialLinkRecord({
				accountId: `ünï-日本-😀-${tag}`,
				email: 'ada@exämple.test',
			});
			const otherProvider = socialLinkRecord({
				provider: 'Google',
				accountId: lower.accountId,
				userId: mintId(),
			});
			for (const record of [lower, upper, unicode, otherProvider]) {
				equal(
					await links.insertSocialLink(record),
					record,
					`insertSocialLink of "${record.provider}"/"${record.accountId}" should write a pair of its own: case is a difference`,
				);
			}

			for (const record of [lower, upper, unicode, otherProvider]) {
				equal(
					await links.findSocialLink(record.provider, record.accountId),
					record,
					`findSocialLink of "${record.provider}"/"${record.accountId}" should answer it as written`,
				);
			}
		},
	},
	{
		id: 'socialLinks.listIsolation',
		group,
		needs,
		name: 'lists one user’s links and only theirs, and an empty list — never null — for a user with none',
		async run({ stores }) {
			const links = socialLinksOf(stores);
			const userId = mintId();
			const own = [
				socialLinkRecord({ userId }),
				socialLinkRecord({ userId, provider: 'github' }),
			];
			const stranger = socialLinkRecord();
			for (const record of [...own, stranger]) {
				await links.insertSocialLink(record);
			}

			const listed = [...(await links.listUserSocialLinks(userId))].sort(
				(a, b) => a.provider.localeCompare(b.provider),
			);
			equal(
				listed,
				[...own].sort((a, b) => a.provider.localeCompare(b.provider)),
				'listUserSocialLinks should answer the user’s own links, verbatim, and no one else’s',
			);
			equal(
				await links.listUserSocialLinks(mintId()),
				[],
				'listUserSocialLinks for a user with none answers [], not null',
			);
		},
	},
];
