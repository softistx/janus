import type {
	OAuthGrantRecord,
	OAuthResourceRevocation,
	OAuthResourceSelector,
	OAuthStore,
} from '@softistx/janus-oauth';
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
	| 'revokeGrantsByResource'
	| 'deleteUserGrants'
>;

type Ctx = StoreContext;

/** Stamps `at` on every still-open token matching `filter`. */
async function closeTokens(
	{ collections }: Ctx,
	filter: { grantId: string } | { userId: string },
	at: Date,
): Promise<void> {
	const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
	await collections.access.updateMany({ ...filter, revokedAt: null }, stamp);
	await collections.refresh.updateMany({ ...filter, revokedAt: null }, stamp);
}

function upsertGrant(
	{ collections }: Ctx,
	grant: OAuthGrantRecord,
): Promise<OAuthGrantRecord> {
	const { grants } = collections;
	return run('upsertGrant', async () => {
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
	});
}

/** Un-transacted by contract: the grant is marked BEFORE its tokens are swept, so a token stored after the mark is closed by a second call. */
function revokeGrant(ctx: Ctx, id: string, at: Date): Promise<boolean> {
	return run('revokeGrant', async () => {
		// A pipeline, so a grant already revoked keeps its first
		// `revokedAt` and still counts as matched.
		const result = await ctx.collections.grants.updateOne({ _id: id }, [
			{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } },
		]);
		if (result.matchedCount !== 1) return false;

		// Always, even when the grant was revoked before: a token stored
		// since (a rotation that raced the first revoke) is closed here.
		await closeTokens(ctx, { grantId: id }, at);
		return true;
	});
}

function revokeUserGrants(ctx: Ctx, userId: string, at: Date): Promise<number> {
	return run('revokeUserGrants', async () => {
		const result = await ctx.collections.grants.updateMany(
			{ userId, revokedAt: null },
			{ $set: { revokedAt: new Date(at.getTime()) } },
		);
		await closeTokens(ctx, { userId }, at);
		return result.modifiedCount;
	});
}

function revokeGrantsByResource(
	{ collections }: Ctx,
	selector: OAuthResourceSelector,
	at: Date,
	dryRun: boolean,
): Promise<OAuthResourceRevocation> {
	const { grants, access, refresh } = collections;
	const { equals, differs } = selector ?? {};
	if (
		(equals === undefined) === (differs === undefined) ||
		typeof (equals ?? differs) !== 'string'
	) {
		return Promise.reject(
			new TypeError(
				'revokeGrantsByResource: pass exactly one of { equals } or { differs }, as a string',
			),
		);
	}
	return run('revokeGrantsByResource', async () => {
		const resource =
			selector.equals !== undefined
				? selector.equals
				: { $ne: selector.differs };
		const open = { resource, revokedAt: null };
		if (dryRun) {
			return {
				grants: await grants.countDocuments(open),
				accessTokens: await access.countDocuments(open),
				refreshTokens: await refresh.countDocuments(open),
			};
		}
		const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
		// Grants first and readable, then the tokens: the order of `revokeGrant`.
		const revokedGrants = await grants.updateMany(open, stamp);
		const revokedAccess = await access.updateMany(open, stamp);
		const revokedRefresh = await refresh.updateMany(open, stamp);
		return {
			grants: revokedGrants.modifiedCount,
			accessTokens: revokedAccess.modifiedCount,
			refreshTokens: revokedRefresh.modifiedCount,
		};
	});
}

function deleteUserGrants(
	{ collections }: Ctx,
	userId: string,
): Promise<number> {
	const { grants, access, refresh, codes } = collections;
	return run('deleteUserGrants', async () => {
		// Grants last: the count is theirs, and a retry after a failure
		// half-way still finds them.
		await access.deleteMany({ userId });
		await refresh.deleteMany({ userId });
		await codes.deleteMany({ userId });
		const result = await grants.deleteMany({ userId });
		return result.deletedCount;
	});
}

/** The grants, and the sweeps of a grant's or a user's tokens that go with revoking or deleting them. */
export function grantStore(ctx: StoreContext): GrantMethods {
	const { grants } = ctx.collections;
	return {
		upsertGrant: (grant) => upsertGrant(ctx, grant),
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
		revokeGrant: (id, at) => revokeGrant(ctx, id, at),
		revokeUserGrants: (userId, at) => revokeUserGrants(ctx, userId, at),
		revokeGrantsByResource: (selector, at, options) =>
			revokeGrantsByResource(ctx, selector, at, options?.dryRun === true),
		deleteUserGrants: (userId) => deleteUserGrants(ctx, userId),
	};
}
