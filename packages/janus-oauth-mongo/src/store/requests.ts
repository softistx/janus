import type { OAuthStore } from '@softistx/janus-oauth';
import { toRequest, toRequestDocument } from '../records';
import { duplicateOf, onId, run, unexpectedDuplicate } from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf } from './scope';

type RequestMethods = Pick<
	OAuthStore,
	| 'insertAuthorizationRequest'
	| 'findAuthorizationRequest'
	| 'consumeAuthorizationRequest'
>;

/** The pending authorization requests. */
export function requestStore({
	collections,
	partition,
}: StoreContext): RequestMethods {
	const { requests } = collections;
	return {
		insertAuthorizationRequest: (request) =>
			run('insertAuthorizationRequest', async () => {
				// `_id` is the only unique index: a duplicate is a retry.
				const duplicate = await duplicateOf(
					requests.insertOne(encode(partition, toRequestDocument(request))),
				);
				if (duplicate !== null && !onId(duplicate)) {
					throw unexpectedDuplicate('insertAuthorizationRequest', duplicate);
				}
			}),

		findAuthorizationRequest: (id) =>
			run('findAuthorizationRequest', async () => {
				const found = await requests.findOne({ _id: keyOf(partition, id) });
				return found === null ? null : toRequest(decode(partition, found));
			}),

		consumeAuthorizationRequest: (id, now) =>
			run('consumeAuthorizationRequest', async () => {
				// One delete answering the document: of concurrent calls, one
				// receives it. A lapsed request is taken out and answers `null`.
				const taken = await requests.findOneAndDelete({
					_id: keyOf(partition, id),
				});
				if (taken === null) return null;
				return taken.expiresAt.getTime() > now.getTime()
					? toRequest(decode(partition, taken))
					: null;
			}),
	};
}
