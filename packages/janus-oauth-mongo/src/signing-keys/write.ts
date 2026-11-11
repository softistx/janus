import type { SigningKeyStore } from '@softistx/janus-oauth';
import { duplicateOf, run } from '../translate';
import type { SigningKeysContext } from './context';
import { documentId, toSigningKeyDocument } from './records';

type WriteMethods = Pick<SigningKeyStore, 'insertKey' | 'retire'>;
type Ctx = SigningKeysContext;

export function writeSigningKeys({
	keys,
	partition,
	sealer,
}: Ctx): WriteMethods {
	return {
		insertKey: (key) =>
			run(
				'insertKey',
				async () => {
					const doc = await toSigningKeyDocument(key, partition, sealer);
					const duplicate = await duplicateOf(keys.insertOne(doc));
					// Either index: the kid is held (a retry), or the status is.
					return duplicate === null;
				},
				'signingKeys',
			),

		retire: (kid, at, publishUntil) =>
			run(
				'retire',
				async () => {
					const result = await keys.updateOne(
						{
							_id: documentId(partition, kid),
							status: { $in: ['current', 'next'] },
						},
						{
							$set: {
								status: 'retired',
								slot: null,
								retiredAt: new Date(at.getTime()),
								publishUntil: new Date(publishUntil.getTime()),
							},
						},
					);
					return result.modifiedCount === 1;
				},
				'signingKeys',
			),
	};
}
