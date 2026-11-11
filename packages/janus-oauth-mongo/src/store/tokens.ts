import type { OAuthStore } from '@softistx/janus-oauth';
import {
	toAccess,
	toAccessDocument,
	toRefresh,
	toRefreshDocument,
} from '../records';
import { duplicateOf, onId, run, unexpectedDuplicate } from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf } from './scope';

type TokenMethods = Pick<
	OAuthStore,
	| 'insertAccessToken'
	| 'findAccessToken'
	| 'revokeAccessToken'
	| 'insertRefreshToken'
	| 'findRefreshToken'
	| 'revokeRefreshToken'
>;

/** The access and refresh tokens; the rotation, which spans both, is `rotate.ts`. */
export function tokenStore({
	collections,
	partition,
}: StoreContext): TokenMethods {
	const { access, refresh } = collections;
	return {
		insertAccessToken: (token) =>
			run('insertAccessToken', async () => {
				const duplicate = await duplicateOf(
					access.insertOne(encode(partition, toAccessDocument(token))),
				);
				if (duplicate !== null && !onId(duplicate)) {
					throw unexpectedDuplicate('insertAccessToken', duplicate);
				}
			}),

		findAccessToken: (tokenHash) =>
			run('findAccessToken', async () => {
				const found = await access.findOne({
					_id: keyOf(partition, tokenHash),
				});
				return found === null ? null : toAccess(decode(partition, found));
			}),

		revokeAccessToken: (tokenHash, at) =>
			run('revokeAccessToken', async () => {
				const result = await access.updateOne(
					{ _id: keyOf(partition, tokenHash) },
					[{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } }],
				);
				return result.matchedCount === 1;
			}),

		insertRefreshToken: (token) =>
			run('insertRefreshToken', async () => {
				const duplicate = await duplicateOf(
					refresh.insertOne(encode(partition, toRefreshDocument(token))),
				);
				if (duplicate !== null && !onId(duplicate)) {
					throw unexpectedDuplicate('insertRefreshToken', duplicate);
				}
			}),

		findRefreshToken: (tokenHash) =>
			run('findRefreshToken', async () => {
				const found = await refresh.findOne({
					_id: keyOf(partition, tokenHash),
				});
				return found === null ? null : toRefresh(decode(partition, found));
			}),

		revokeRefreshToken: (tokenHash, at) =>
			run('revokeRefreshToken', async () => {
				const result = await refresh.updateOne(
					{ _id: keyOf(partition, tokenHash) },
					[{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } }],
				);
				return result.matchedCount === 1;
			}),
	};
}
