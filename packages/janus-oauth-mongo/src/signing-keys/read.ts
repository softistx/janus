import type { SigningKeyStore } from '@softistx/janus-oauth';
import type { Document } from 'mongodb';
import { run } from '../translate';
import type { SigningKeysContext } from './context';
import { toPublicSigningKey, toSigningKey } from './records';

type ReadMethods = Pick<
	SigningKeyStore,
	'findKeys' | 'findCurrentKey' | 'findPublicKeys'
>;
type Ctx = SigningKeysContext;

/** The keys published at `now`, oldest first; `projection` leaves fields unread. */
function published({ keys, partition }: Ctx, now: Date, projection?: Document) {
	return keys
		.find(
			{
				partition,
				$or: [
					{ status: { $in: ['current', 'next'] } },
					{ status: 'retired', publishUntil: { $gt: now } },
				],
			},
			projection === undefined ? {} : { projection },
		)
		.sort({ createdAt: 1, kid: 1 })
		.toArray();
}

export function readSigningKeys(ctx: Ctx): ReadMethods {
	return {
		findKeys: (now) =>
			run(
				'findKeys',
				async () => {
					const docs = await published(ctx, now);
					return Promise.all(docs.map((doc) => toSigningKey(doc, ctx.sealer)));
				},
				'signingKeys',
			),
		// One read, one decryption: the other keys' `sealed` is never touched.
		findCurrentKey: () =>
			run(
				'findCurrentKey',
				async () => {
					const doc = await ctx.keys.findOne({
						partition: ctx.partition,
						status: 'current',
					});
					return doc === null ? null : toSigningKey(doc, ctx.sealer);
				},
				'signingKeys',
			),
		// Never reads `sealed`, so nothing is decrypted.
		findPublicKeys: (now) =>
			run(
				'findPublicKeys',
				async () => {
					const docs = await published(ctx, now, { sealed: 0 });
					return docs.map((doc) => toPublicSigningKey(doc));
				},
				'signingKeys',
			),
	};
}
