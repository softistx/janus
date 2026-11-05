import type { OAuthStore } from '@softistx/janus-oauth';
import { toGrant, toGrantDocument } from '../records';
import { duplicateOf, onKey, run, unexpectedDuplicate } from '../translate';
import type { StoreContext } from './context';

type GrantMethods = Pick<
	OAuthStore,
	| 'upsertGrant'
	| 'findGrant'
	| 'findUserGrant'
	| 'listUserGrants'
	| 'revokeGrant'
	| 'revokeUserGrants'
	| 'deleteUserGrants'
>;

/** The grants, and the sweeps of a grant's or a user's tokens that go with revoking or deleting them. */
export function grantStore({ collections }: StoreContext): GrantMethods {
	const { grants, access, refresh, codes } = collections;
	return {
		upsertGrant: (grant) =>
			run('upsertGrant', async () => {
				const key = {
					userId: grant.userId,
					clientId: grant.clientId,
					resource: grant.resource,
				};
				const document = toGrantDocument(grant);
				// Two concurrent upserts on a new key can both try to insert; the
				// unique index refuses the second, which then finds the first.
				for (let attempt = 0; ; attempt += 1) {
					try {
						const stored = await grants.findOneAndUpdate(
							key,
							{
								$set: {
									scopes: document.scopes,
									updatedAt: document.updatedAt,
									revokedAt: null,
								},
								$setOnInsert: {
									_id: document._id,
									createdAt: document.createdAt,
								},
							},
							{ upsert: true, returnDocument: 'after' },
						);
						if (stored === null) {
							throw new Error('the upsert answered no document');
						}
						return toGrant(stored);
					} catch (error) {
						const duplicate = await duplicateOf(Promise.reject(error));
						if (duplicate === null) throw error;
						if (attempt === 0 && onKey(duplicate)) continue;
						throw unexpectedDuplicate('upsertGrant', duplicate);
					}
				}
			}),

		findGrant: (id) =>
			run('findGrant', async () => {
				const found = await grants.findOne({ _id: id });
				return found === null ? null : toGrant(found);
			}),

		findUserGrant: (userId, clientId, resource) =>
			run('findUserGrant', async () => {
				const found = await grants.findOne({ userId, clientId, resource });
				return found === null ? null : toGrant(found);
			}),

		listUserGrants: (userId) =>
			run('listUserGrants', async () => {
				const found = await grants.find({ userId }).sort({ _id: 1 }).toArray();
				return found.map(toGrant);
			}),

		// Un-transacted by contract: the grant is marked BEFORE its tokens are
		// swept, so a token stored after the mark is closed by a second call.
		revokeGrant: (id, at) =>
			run('revokeGrant', async () => {
				// A pipeline, so a grant already revoked keeps its first
				// `revokedAt` and still counts as matched.
				const result = await grants.updateOne({ _id: id }, [
					{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } },
				]);
				if (result.matchedCount !== 1) return false;

				// Always, even when the grant was revoked before: a token stored
				// since (a rotation that raced the first revoke) is closed here.
				const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
				await access.updateMany({ grantId: id, revokedAt: null }, stamp);
				await refresh.updateMany({ grantId: id, revokedAt: null }, stamp);
				return true;
			}),

		revokeUserGrants: (userId, at) =>
			run('revokeUserGrants', async () => {
				const result = await grants.updateMany(
					{ userId, revokedAt: null },
					{ $set: { revokedAt: new Date(at.getTime()) } },
				);
				const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
				await access.updateMany({ userId, revokedAt: null }, stamp);
				await refresh.updateMany({ userId, revokedAt: null }, stamp);
				return result.modifiedCount;
			}),

		deleteUserGrants: (userId) =>
			run('deleteUserGrants', async () => {
				// Grants last: the count is theirs, and a retry after a failure
				// half-way still finds them.
				await access.deleteMany({ userId });
				await refresh.deleteMany({ userId });
				await codes.deleteMany({ userId });
				const result = await grants.deleteMany({ userId });
				return result.deletedCount;
			}),
	};
}
