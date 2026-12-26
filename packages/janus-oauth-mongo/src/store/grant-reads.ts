import {
	type OAuthGrantSummary,
	type OAuthPage,
	type OAuthPageOptions,
	type OAuthStore,
	oauthPageLimit,
} from '@softistx/janus-oauth';
import { toGrant, toGrantSummary, toReadGrant } from '../records';
import { run } from '../translate';
import type { StoreContext } from './context';
import { decode, keyOf, where } from './scope';

type GrantReads = Required<
	Pick<
		OAuthStore,
		| 'findGrant'
		| 'findUserGrant'
		| 'listUserGrants'
		| 'listClientGrants'
		| 'listBoundGrants'
		| 'listGrantsBySid'
	>
>;

/** One page of the grants matching `filter`, in `_id` order; one whose details cannot be read is marked. */
async function pageOf(
	{ collections, partition }: StoreContext,
	filter: Record<string, string>,
	options: OAuthPageOptions | undefined,
): Promise<OAuthPage<OAuthGrantSummary>> {
	const limit = oauthPageLimit(options);
	const cursor = options?.cursor;
	const found = await collections.grants
		.find({
			...where(partition),
			...filter,
			...(cursor === undefined
				? {}
				: { _id: { $gt: keyOf(partition, cursor) } }),
		})
		.sort({ _id: 1 })
		.limit(limit + 1)
		.toArray();
	const page = found
		.slice(0, limit)
		.map((document) => toGrantSummary(decode(partition, document)));
	const last = page.at(-1);
	return {
		items: page,
		nextCursor: found.length > limit && last ? last.id : null,
	};
}

/** The grant reads: one grant, a user's, and the pages of a client's or an object's. */
export function grantReads(ctx: StoreContext): GrantReads {
	const { grants, access, refresh } = ctx.collections;
	const { partition } = ctx;
	return {
		findGrant: (id, options) =>
			run('findGrant', async () => {
				const found = await grants.findOne({ _id: keyOf(partition, id) });
				if (found === null) return null;
				const read = options?.markUnreadable ? toGrantSummary : toReadGrant;
				return read(decode(partition, found));
			}),
		findUserGrant: (userId, clientId, resource) =>
			run('findUserGrant', async () => {
				const found = await grants.findOne({
					...where(partition),
					userId,
					clientId,
					resource,
				});
				return found === null ? null : toReadGrant(decode(partition, found));
			}),
		listUserGrants: (userId, options) =>
			run('listUserGrants', async () => {
				const found = await grants
					.find({ ...where(partition), userId })
					.sort({ _id: 1 })
					.toArray();
				const read = options?.markUnreadable ? toGrantSummary : toGrant;
				return found.map((document) => read(decode(partition, document)));
			}),
		listClientGrants: (clientId, options) =>
			run('listClientGrants', () => pageOf(ctx, { clientId }, options)),
		listGrantsBySid: (sid, now) =>
			run('listGrantsBySid', async () => {
				const standing = { ...where(partition), sid, revokedAt: null };
				const [viaAccess, viaRefresh] = await Promise.all([
					access.find({ ...standing, expiresAt: { $gt: now } }).toArray(),
					refresh
						.find({ ...standing, expiresAt: { $gt: now }, rotatedAt: null })
						.toArray(),
				]);
				const found = new Map<string, string>();
				for (const token of [...viaAccess, ...viaRefresh]) {
					found.set(token.grantId, token.clientId);
				}
				return [...found]
					.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
					.map(([grantId, clientId]) => ({ grantId, clientId }));
			}),
		listBoundGrants: (bound, options) =>
			run('listBoundGrants', () =>
				pageOf(
					ctx,
					{ 'bound.type': bound.type, 'bound.id': bound.id },
					options,
				),
			),
	};
}
