import type { SigningKeyStore } from '@softistx/janus-oauth';
import { inTransaction } from '../transaction';
import { run } from '../translate';
import type { SigningKeysContext } from './context';
import { documentId } from './records';

type PromoteMethods = Pick<SigningKeyStore, 'promote'>;

/** All or nothing: the `current` keys retire and the `next` key becomes current, in one transaction. */
export function promoteSigningKey({
	db,
	keys,
	partition,
}: SigningKeysContext): PromoteMethods {
	return {
		promote: (kid, at, publishUntil) =>
			run(
				'promote',
				() =>
					inTransaction(db, async (session) => {
						const id = documentId(partition, kid);
						// Read first: a gone `next` key writes nothing.
						const next = await keys.findOne(
							{ _id: id, status: 'next' },
							{ session },
						);
						if (next === null) return false;
						await keys.updateMany(
							{ partition, status: 'current' },
							{
								$set: {
									status: 'retired',
									slot: null,
									retiredAt: new Date(at.getTime()),
									publishUntil: new Date(publishUntil.getTime()),
								},
							},
							{ session },
						);
						const promoted = await keys.updateOne(
							{ _id: id, status: 'next' },
							{
								$set: {
									status: 'current',
									slot: 'current',
									activatedAt: new Date(at.getTime()),
								},
							},
							{ session },
						);
						// A concurrent promote won between the read and the write: the
						// transaction conflicts and retries, so this is a defence only.
						return promoted.modifiedCount === 1;
					}),
				'signingKeys',
			),
	};
}
