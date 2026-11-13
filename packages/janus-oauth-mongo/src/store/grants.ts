import {
	type OAuthGrantRecord,
	type OAuthResourceRevocation,
	type OAuthResourceSelector,
	type OAuthStore,
	oauthPageLimit,
} from '@softistx/janus-oauth';
import { toGrant, toGrantDocument } from '../records';
import { duplicateOf, onKey, run, unexpectedDuplicate } from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf, where } from './scope';

type GrantMethods = Required<
	Pick<
		OAuthStore,
		| 'upsertGrant'
		| 'findGrant'
		| 'findUserGrant'
		| 'listUserGrants'
		| 'revokeGrant'
		| 'revokeUserGrants'
		| 'revokeGrantsByResource'
		| 'deleteUserGrants'
		| 'listClientGrants'
		| 'revokeClientGrants'
	>
>;

type Ctx = StoreContext;

/** Stamps `at` on every still-open token matching `filter`. */
async function closeTokens(
	{ collections, partition }: Ctx,
	filter: { grantId: string } | { userId: string } | { clientId: string },
	at: Date,
): Promise<void> {
	const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
	const open = { ...where(partition), ...filter, revokedAt: null };
	await collections.access.updateMany(open, stamp);
	await collections.refresh.updateMany(open, stamp);
}

function upsertGrant(
	{ collections, partition }: Ctx,
	grant: OAuthGrantRecord,
): Promise<OAuthGrantRecord> {
	const { grants } = collections;
	return run('upsertGrant', async () => {
		const key = {
			...where(partition),
			userId: grant.userId,
			clientId: grant.clientId,
			resource: grant.resource,
		};
		const document = encode(partition, toGrantDocument(grant));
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
				return toGrant(decode(partition, stored));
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
		const result = await ctx.collections.grants.updateOne(
			{ _id: keyOf(ctx.partition, id) },
			[{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } }],
		);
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
			{ ...where(ctx.partition), userId, revokedAt: null },
			{ $set: { revokedAt: new Date(at.getTime()) } },
		);
		await closeTokens(ctx, { userId }, at);
		return result.modifiedCount;
	});
}

function revokeClientGrants(
	ctx: Ctx,
	clientId: string,
	at: Date,
): Promise<number> {
	return run('revokeClientGrants', async () => {
		const result = await ctx.collections.grants.updateMany(
			{ ...where(ctx.partition), clientId, revokedAt: null },
			{ $set: { revokedAt: new Date(at.getTime()) } },
		);
		// Always, even when no grant was open: a token stored since is closed.
		await closeTokens(ctx, { clientId }, at);
		return result.modifiedCount;
	});
}

function revokeGrantsByResource(
	{ collections, partition }: Ctx,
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
		const open = { ...where(partition), resource, revokedAt: null };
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
	{ collections, partition }: Ctx,
	userId: string,
): Promise<number> {
	const { grants, access, refresh, codes } = collections;
	return run('deleteUserGrants', async () => {
		// Grants last: the count is theirs, and a retry after a failure
		// half-way still finds them.
		const mine = { ...where(partition), userId };
		await access.deleteMany(mine);
		await refresh.deleteMany(mine);
		await codes.deleteMany(mine);
		const result = await grants.deleteMany(mine);
		return result.deletedCount;
	});
}

/** The grants, and the sweeps of a grant's or a user's tokens that go with revoking or deleting them. */
export function grantStore(ctx: StoreContext): GrantMethods {
	const { grants } = ctx.collections;
	const { partition } = ctx;
	return {
		upsertGrant: (grant) => upsertGrant(ctx, grant),
		findGrant: (id) =>
			run('findGrant', async () => {
				const found = await grants.findOne({ _id: keyOf(partition, id) });
				return found === null ? null : toGrant(decode(partition, found));
			}),
		findUserGrant: (userId, clientId, resource) =>
			run('findUserGrant', async () => {
				const found = await grants.findOne({
					...where(partition),
					userId,
					clientId,
					resource,
				});
				return found === null ? null : toGrant(decode(partition, found));
			}),
		listUserGrants: (userId) =>
			run('listUserGrants', async () => {
				const found = await grants
					.find({ ...where(partition), userId })
					.sort({ _id: 1 })
					.toArray();
				return found.map((document) => toGrant(decode(partition, document)));
			}),
		listClientGrants: (clientId, options) =>
			run('listClientGrants', async () => {
				const limit = oauthPageLimit(options);
				const cursor = options?.cursor;
				const found = await grants
					.find({
						...where(partition),
						clientId,
						...(cursor === undefined
							? {}
							: { _id: { $gt: keyOf(partition, cursor) } }),
					})
					.sort({ _id: 1 })
					.limit(limit + 1)
					.toArray();
				const page = found
					.slice(0, limit)
					.map((document) => toGrant(decode(partition, document)));
				const last = page.at(-1);
				return {
					items: page,
					nextCursor: found.length > limit && last ? last.id : null,
				};
			}),
		revokeClientGrants: (clientId, at) => revokeClientGrants(ctx, clientId, at),
		revokeGrant: (id, at) => revokeGrant(ctx, id, at),
		revokeUserGrants: (userId, at) => revokeUserGrants(ctx, userId, at),
		revokeGrantsByResource: (selector, at, options) =>
			revokeGrantsByResource(ctx, selector, at, options?.dryRun === true),
		deleteUserGrants: (userId) => deleteUserGrants(ctx, userId),
	};
}
