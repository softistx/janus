import { mintId } from '@softistx/janus';
import type {
	OAuthGrantRecord,
	OAuthResourceRevocation,
	OAuthResourceSelector,
	OAuthStore,
} from '@softistx/janus-oauth';
import { toGrant, toGrantDocument } from '../records';
import { duplicateOf, onKey, run, unexpectedDuplicate } from '../translate';
import type { StoreContext } from './context';
import { grantReads } from './grant-reads';
import { decode, encode, keyOf, where } from './scope';
import { spendDevices } from './spend-devices';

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
		| 'listBoundGrants'
		| 'listGrantsBySid'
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

/** The members of a grant a consent without them removes. */
const unsetOf = (document: {
	readonly bound?: unknown;
	readonly authorizationDetails?: unknown;
}) => [
	...(document.bound === undefined ? ['bound' as const] : []),
	...(document.authorizationDetails === undefined
		? ['authorizationDetails' as const]
		: []),
];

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
		let document = encode(partition, toGrantDocument(grant));
		// A revoked grant is never re-opened: it is removed and a new grant, under
		// a new id, takes its place, so nothing issued under it stands again.
		const replaced = await grants.findOneAndDelete({
			...key,
			revokedAt: { $ne: null },
		});
		if (replaced !== null && replaced._id === document._id) {
			document = encode(partition, toGrantDocument({ ...grant, id: mintId() }));
		}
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
							...(document.bound === undefined
								? {}
								: { bound: document.bound }),
							...(document.authorizationDetails === undefined
								? {}
								: { authorizationDetails: document.authorizationDetails }),
						},
						$setOnInsert: {
							_id: document._id,
							createdAt: document.createdAt,
						},
						// The new grant's bound object and details replace the old
						// ones, or none.
						...(unsetOf(document).length === 0
							? {}
							: {
									$unset: Object.fromEntries(
										unsetOf(document).map((k) => [k, '']),
									),
								}),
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
function revokeGrant(
	ctx: Ctx,
	id: string,
	at: Date,
	spare?: string,
): Promise<boolean> {
	return run('revokeGrant', async () => {
		// A pipeline, so a grant already revoked keeps its first
		// `revokedAt` and still counts as matched.
		const result = await ctx.collections.grants.updateOne(
			{ _id: keyOf(ctx.partition, id) },
			[{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } }],
		);
		// Always, even when the grant was revoked before: a token stored
		// since (a rotation that raced the first revoke) is closed here.
		if (result.matchedCount === 1) await closeTokens(ctx, { grantId: id }, at);
		await spendDevices(ctx, { grantId: id }, spare);
		return result.matchedCount === 1;
	});
}

function revokeUserGrants(ctx: Ctx, userId: string, at: Date): Promise<number> {
	return run('revokeUserGrants', async () => {
		const result = await ctx.collections.grants.updateMany(
			{ ...where(ctx.partition), userId, revokedAt: null },
			{ $set: { revokedAt: new Date(at.getTime()) } },
		);
		await closeTokens(ctx, { userId }, at);
		await spendDevices(ctx, { userId });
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
		await spendDevices(ctx, { clientId });
		return result.modifiedCount;
	});
}

function revokeGrantsByResource(
	ctx: Ctx,
	selector: OAuthResourceSelector,
	at: Date,
	dryRun: boolean,
): Promise<OAuthResourceRevocation> {
	const { grants, access, refresh } = ctx.collections;
	const { partition } = ctx;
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
		await spendDevices(ctx, { resource });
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
	const { grants, access, refresh, codes, devices } = collections;
	return run('deleteUserGrants', async () => {
		// Grants last: the count is theirs, and a retry after a failure
		// half-way still finds them.
		const mine = { ...where(partition), userId };
		await access.deleteMany(mine);
		await refresh.deleteMany(mine);
		await codes.deleteMany(mine);
		await devices.deleteMany(mine);
		const result = await grants.deleteMany(mine);
		return result.deletedCount;
	});
}

/** The grants, and the sweeps of a grant's or a user's tokens that go with revoking or deleting them. */
export function grantStore(ctx: StoreContext): GrantMethods {
	return {
		upsertGrant: (grant) => upsertGrant(ctx, grant),
		...grantReads(ctx),
		revokeClientGrants: (clientId, at) => revokeClientGrants(ctx, clientId, at),
		revokeGrant: (id, at, options) => revokeGrant(ctx, id, at, options?.spare),
		revokeUserGrants: (userId, at) => revokeUserGrants(ctx, userId, at),
		revokeGrantsByResource: (selector, at, options) =>
			revokeGrantsByResource(ctx, selector, at, options?.dryRun === true),
		deleteUserGrants: (userId) => deleteUserGrants(ctx, userId),
	};
}
