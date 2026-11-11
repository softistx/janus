/**
 * The answers of the invitation resolvers: a core result as the plain object
 * the schema's fields read, timestamps as ISO-8601 strings; and the two
 * arguments that are checked here.
 */

import type {
	Invitation,
	InvitationPreview,
	InvitationStatus,
} from '@softistx/janus';
import { GraphQLError } from 'graphql';
import type { InvitationOut, PageOut, PreviewOut } from './types';

const iso = (date: Date | null): string | null =>
	date === null ? null : date.toISOString();

export const invitationOut = (i: Invitation): InvitationOut => ({
	id: i.id,
	scope: i.scope,
	email: i.email,
	name: i.name,
	role: i.role,
	locale: i.locale,
	ref: i.ref,
	type: i.type,
	status: i.status,
	invitedBy: i.invitedBy,
	createdAt: i.createdAt.toISOString(),
	updatedAt: i.updatedAt.toISOString(),
	expiresAt: i.expiresAt.toISOString(),
	acceptedBy: i.acceptedBy,
	acceptedAt: iso(i.acceptedAt),
	revokedAt: iso(i.revokedAt),
	revokedBy: i.revokedBy,
	resentBy: i.resentBy,
});

export const previewOut = (
	p: InvitationPreview,
	organization: string | null = null,
): PreviewOut => ({
	id: p.id,
	scope: p.scope,
	email: p.email,
	name: p.name,
	role: p.role,
	locale: p.locale,
	type: p.type,
	organization,
	expiresAt: p.expiresAt.toISOString(),
	needsPassword: p.needsPassword,
});

export const pageOut = (
	page: {
		readonly items: readonly Invitation[];
		readonly nextCursor: string | null;
	},
	counted: PageOut['counted'],
): PageOut => ({
	items: page.items.map(invitationOut),
	nextCursor: page.nextCursor,
	counted,
});

/** The `role` and `ref` filters: each only when given, and non-empty (BAD_USER_INPUT otherwise). */
export function textFiltersOf(
	role: string | null | undefined,
	ref: string | null | undefined,
) {
	if (role === '') throw badInput('role must be a non-empty string');
	if (ref === '') throw badInput('ref must be a non-empty string');
	return {
		...(role == null ? {} : { role }),
		...(ref == null ? {} : { ref }),
	};
}

/** The `order` argument as the core's: `OLDEST` (the default) is `asc`. */
export function orderOf(order: 'OLDEST' | 'NEWEST' | null | undefined) {
	return order == null
		? {}
		: ({ order: order === 'NEWEST' ? 'desc' : 'asc' } as const);
}

/** The `lapsed` argument as the core's: `EXCLUDE` is `exclude`, `ONLY` is `only`. */
export function lapsedOf(lapsed: 'EXCLUDE' | 'ONLY' | null | undefined) {
	return lapsed == null
		? {}
		: ({ lapsed: lapsed === 'ONLY' ? 'only' : 'exclude' } as const);
}

/**
 * Not denial(): that one speaks of access, this is a bad argument. `field`
 * names it when it is one argument, as `INVITATION_INVALID` does.
 */
function badInput(message: string, field?: string): GraphQLError {
	return new GraphQLError(message, {
		extensions: {
			code: 'BAD_USER_INPUT',
			http: { status: 400 },
			...(field === undefined ? {} : { field }),
		},
	});
}

/**
 * The longest each string argument of the invitation fields may be. The core
 * bounds `scope`, `role`, `name`, `email`, `locale` and `ref` as `issue`
 * keeps them, and a code is 43 characters; these are the same numbers, held
 * here so an oversized argument is refused before `authorize`, a hash or a
 * store is asked. They mirror `SCOPE_MAX`, `ROLE_MAX`, `NAME_MAX`,
 * `EMAIL_MAX`, `LOCALE_MAX` and `REF_MAX` of `@softistx/janus`
 * (`auth/invitations/input.ts`); resolvers.limits.spec.ts fails on a drift
 * downwards. The core has no maximum on a password: 1024 is this
 * layer's.
 */
export const INVITATION_LIMITS = {
	code: 43,
	password: 1024,
	scope: 512,
	role: 100,
	name: 100,
	email: 254,
	locale: 35,
	ref: 100,
} as const;

/** Arguments whose length the core measures once trimmed. */
const TRIMMED: readonly string[] = ['name', 'email'];

/**
 * Refuses (`BAD_USER_INPUT`, 400, `field`) an argument longer than its
 * maximum. Absent arguments pass, and the message never echoes the value.
 */
export function boundedArgs(
	args: Partial<
		Record<keyof typeof INVITATION_LIMITS, string | null | undefined>
	>,
): void {
	for (const [field, value] of Object.entries(args)) {
		if (typeof value !== 'string') continue;
		const max = INVITATION_LIMITS[field as keyof typeof INVITATION_LIMITS];
		const length = TRIMMED.includes(field) ? value.trim().length : value.length;
		if (length > max) {
			throw badInput(`${field} must be at most ${max} characters`, field);
		}
	}
}

const STATUSES: readonly string[] = ['pending', 'accepted', 'revoked'];

/** The `status` filter: absent, or one of the three statuses. */
export function statusOf(status: string | null | undefined) {
	if (status == null) return {};
	if (!STATUSES.includes(status)) {
		throw badInput('status must be pending, accepted or revoked');
	}
	return { status: status as InvitationStatus };
}

/** The `limit`: absent, or a positive integer (the core bounds it at 100). */
export function limitOf(limit: number | null | undefined) {
	if (limit == null) return {};
	if (!Number.isSafeInteger(limit) || limit < 1) {
		throw badInput('limit must be a positive integer');
	}
	return { limit };
}
