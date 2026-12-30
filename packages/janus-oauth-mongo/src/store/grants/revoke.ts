import type {
	OAuthResourceRevocation,
	OAuthResourceSelector,
} from '@softistx/janus-oauth';
import { run } from '../../translate';
import type { StoreContext } from '../context';
import { keyOf, where } from '../scope';
import { spendDevices } from '../spend-devices';

type Ctx = StoreContext;

/** Stamps `at` on every still-open token matching `filter`, and counts them. */
export async function closeTokens(
	{ collections, partition }: Ctx,
	filter:
		| { grantId: string }
		| { userId: string }
		| { clientId: string }
		| { sid: string },
	at: Date,
): Promise<{ accessTokens: number; refreshTokens: number }> {
	const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
	const open = { ...where(partition), ...filter, revokedAt: null };
	const access = await collections.access.updateMany(open, stamp);
	const refresh = await collections.refresh.updateMany(open, stamp);
	return {
		accessTokens: access.modifiedCount,
		refreshTokens: refresh.modifiedCount,
	};
}

/** Un-transacted by contract: the grant is marked BEFORE its tokens are swept, so a token stored after the mark is closed by a second call. */
export function revokeGrant(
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
		// since (a rotation that raced the first revoke) is closed here, and
		// so is one raced past a grant that was replaced (deleted) meanwhile.
		await closeTokens(ctx, { grantId: id }, at);
		await spendDevices(ctx, { grantId: id }, spare);
		return result.matchedCount === 1;
	});
}

export function revokeUserGrants(
	ctx: Ctx,
	userId: string,
	at: Date,
): Promise<number> {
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

export function revokeClientGrants(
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

export function revokeGrantsByResource(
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

export function deleteUserGrants(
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
