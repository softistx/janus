import type { Id, SocialLinkRecord, SocialLinkStore } from '@softistx/janus';
import { StoreFailure } from '@softistx/janus';
import { type DocumentOf, getCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { partitionedSocialLinks, socialLinks } from '../collections';
import { type Partition, where } from '../partition';
import { run, settle } from '../translate';

type SocialLinkDocument = DocumentOf<typeof socialLinks>;

// Rebuilt field by field, never spread: a spread would hand the core `_id`
// and the `id` getter `@softistx/mongo` adds.
function toRecord(document: SocialLinkDocument): SocialLinkRecord {
	return {
		provider: document.provider,
		accountId: document.accountId,
		userId: document.userId as Id,
		email: document.email,
		createdAt: document.createdAt,
	};
}

/**
 * The optional `socialLinks` slot over one MongoDB database.
 *
 * `insertSocialLink` is one **upsert on the unique pair** with
 * `$setOnInsert`: the write happens only if the pair is absent, whoever asks.
 * Two upserts racing on an absent pair can both miss, and the loser is
 * refused by the unique index (`E11000`); it then reads the winner, which is
 * what the port asks it to answer. A read follows, never precedes, the write.
 */
export function socialLinkStore(
	db: Db,
	partition: Partition = null,
): SocialLinkStore {
	const collection = getCollection(
		db,
		partition === null
			? socialLinks
			: (partitionedSocialLinks as unknown as typeof socialLinks),
	);
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('socialLinks', operation, body);

	const held = async (provider: string, accountId: string) => {
		const found = await collection.raw.findOne({
			provider,
			accountId,
			...where(partition),
		});
		return found === null ? null : toRecord(found as SocialLinkDocument);
	};

	return {
		insertSocialLink: (record) =>
			run$('insertSocialLink', async () => {
				// The filter pins the pair, so the upsert's insert carries it too.
				await settle(
					collection.raw.updateOne(
						{
							provider: record.provider,
							accountId: record.accountId,
							...where(partition),
						},
						{
							$setOnInsert: {
								userId: record.userId,
								email: record.email,
								createdAt: record.createdAt,
							},
						},
						{ upsert: true },
					),
				);

				const stored = await held(record.provider, record.accountId);
				if (stored !== null) return stored;
				// The write landed or lost a race to a row, so the row is there:
				// its absence is a failure, never an answer.
				throw new StoreFailure(
					'socialLinks.insertSocialLink: the link was written and cannot be read back',
					{ slot: 'socialLinks', operation: 'insertSocialLink' },
				);
			}),

		findSocialLink: (provider, accountId) =>
			run$('findSocialLink', () => held(provider, accountId)),

		listUserSocialLinks: (userId) =>
			run$('listUserSocialLinks', async () => {
				const found = await collection.raw
					.find({ userId, ...where(partition) })
					.toArray();
				return found.map((document) =>
					toRecord(document as SocialLinkDocument),
				);
			}),

		countSocialLinks: (provider) =>
			run$('countSocialLinks', () =>
				// The prefix of the unique `(provider, accountId)` index.
				collection.raw.countDocuments({ provider, ...where(partition) }),
			),

		deleteSocialLink: (userId, provider, accountId) =>
			run$('deleteSocialLink', async () => {
				// One conditional delete: the owner is in the filter.
				const result = await collection.raw.deleteOne({
					provider,
					accountId,
					userId,
					...where(partition),
				});
				return result.deletedCount === 1;
			}),

		deleteUserSocialLinks: (userId) =>
			run$('deleteUserSocialLinks', async () => {
				const result = await collection.raw.deleteMany({
					userId,
					...where(partition),
				});
				return result.deletedCount;
			}),
	};
}
