import type { CollectionDefinition } from '@softistx/mongo';
import { INVITATION_GRACE_SECONDS, type invitations } from '../collections';

type InvitationsDefinition = CollectionDefinition<
	typeof invitations.schema,
	typeof invitations.stamps
>;

/** What `syncMongoInvitations` does with the `expiry` TTL index. */
export interface InvitationsExpiry {
	/**
	 * Days a lapsed invitation stays in the database after `expiresAt` before
	 * the TTL monitor drops it. An integer of 0 or more; defaults to 30. The
	 * grace keeps an expired invitation listable, so an organization sees
	 * "expired" rather than an invitation that vanished.
	 */
	graceDays?: number;
	/**
	 * Keep accepted invitations for good, as a history of who joined and when:
	 * the TTL index then drops only the invitations that are not accepted.
	 * Defaults to `false`: every invitation is dropped, whatever its status.
	 */
	keepAccepted?: boolean;
	/**
	 * Keep revoked invitations for good, so that revoked history imported with
	 * `auth.invitations.importHistory` outlives the grace. Defaults to `false`.
	 */
	keepRevoked?: boolean;
	/**
	 * Keep lapsed pending invitations for good: those whose status is still
	 * `pending` after `expiresAt`, as an import of an older system's lapsed
	 * invitations leaves them. The TTL index sees only the stored status, so a
	 * native pending invitation that lapsed is kept too: it stays listed and
	 * `issue` to its address still revokes it. Defaults to `false`.
	 */
	keepLapsed?: boolean;
}

const SECONDS_PER_DAY = 24 * 60 * 60;

/**
 * Validates `expiry` and returns the definition with its `expiry` index
 * adjusted. `undefined`, `{}` and the defaults give an identical definition.
 * A TypeError is thrown before any I/O.
 */
export function withExpiry(
	definition: InvitationsDefinition,
	expiry: InvitationsExpiry | undefined,
	where: string,
): InvitationsDefinition {
	if (expiry === undefined) return definition;
	if (typeof expiry !== 'object' || expiry === null || Array.isArray(expiry)) {
		throw new TypeError(
			`${where}: expiry is an object, { graceDays?, keepAccepted?, keepRevoked?, keepLapsed? }`,
		);
	}
	const { graceDays, keepAccepted, keepRevoked, keepLapsed } = expiry;
	if (
		graceDays !== undefined &&
		(typeof graceDays !== 'number' ||
			!Number.isSafeInteger(graceDays) ||
			graceDays < 0)
	) {
		throw new TypeError(
			`${where}: expiry.graceDays is an integer of 0 or more, the days an invitation stays after it lapsed`,
		);
	}
	if (keepAccepted !== undefined && typeof keepAccepted !== 'boolean') {
		throw new TypeError(
			`${where}: expiry.keepAccepted is a boolean, whether accepted invitations are kept`,
		);
	}
	if (keepRevoked !== undefined && typeof keepRevoked !== 'boolean') {
		throw new TypeError(
			`${where}: expiry.keepRevoked is a boolean, whether revoked invitations are kept`,
		);
	}
	if (keepLapsed !== undefined && typeof keepLapsed !== 'boolean') {
		throw new TypeError(
			`${where}: expiry.keepLapsed is a boolean, whether lapsed pending invitations are kept`,
		);
	}

	const expireAfterSeconds =
		graceDays === undefined
			? INVITATION_GRACE_SECONDS
			: graceDays * SECONDS_PER_DAY;
	/**
	 * MongoDB's partial filters take no `$ne` nor `$nin`, so the filter lists
	 * the statuses to drop. It is derived from the schema's enum: a status added
	 * later is dropped like the others, never kept forever by accident.
	 */
	const kept = new Set<string>([
		...(keepAccepted === true ? ['accepted'] : []),
		...(keepRevoked === true ? ['revoked'] : []),
		...(keepLapsed === true ? ['pending'] : []),
	]);
	const dropped = definition.schema.shape.status.options.filter(
		(status) => !kept.has(status),
	);
	return {
		...definition,
		indexes: (definition.indexes ?? []).map((index) =>
			index.name === 'expiry'
				? {
						...index,
						expireAfterSeconds,
						...(kept.size > 0
							? { partialFilterExpression: { status: { $in: dropped } } }
							: {}),
					}
				: index,
		),
	};
}
