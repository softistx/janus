import type { OAuthStore } from '@softistx/janus-oauth';
import { toCode, toCodeDocument } from '../records';
import { duplicateOf, onId, run, unexpectedDuplicate } from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf } from './scope';

type CodeMethods = Pick<OAuthStore, 'insertOAuthCode' | 'consumeOAuthCode'>;

/** The authorization codes. */
export function codeStore({
	collections,
	partition,
}: StoreContext): CodeMethods {
	const { codes } = collections;
	return {
		insertOAuthCode: (code) =>
			run('insertOAuthCode', async () => {
				const duplicate = await duplicateOf(
					codes.insertOne(encode(partition, toCodeDocument(code))),
				);
				if (duplicate !== null && !onId(duplicate)) {
					throw unexpectedDuplicate('insertOAuthCode', duplicate);
				}
			}),

		consumeOAuthCode: (codeHash, now) =>
			run('consumeOAuthCode', async () => {
				// **One conditional write**, answering the document as it was
				// before: exactly one caller ever matches `consumedAt: null`.
				const spent = await codes.findOneAndUpdate(
					{
						_id: keyOf(partition, codeHash),
						consumedAt: null,
						expiresAt: { $gt: now },
					},
					{ $set: { consumedAt: new Date(now.getTime()) } },
					{ returnDocument: 'before' },
				);
				if (spent !== null)
					return { status: 'consumed', code: toCode(decode(partition, spent)) };

				// Not matched: spent before (a replay, even a lapsed one),
				// lapsed unspent, or never there.
				const found = await codes.findOne({ _id: keyOf(partition, codeHash) });
				if (found !== null && found.consumedAt !== null) {
					return { status: 'replayed', code: toCode(decode(partition, found)) };
				}
				return { status: 'absent' };
			}),
	};
}
