import type { InvitationStore } from '../../../auth/port/types';
import { JanusError, StoreFailure } from '../../../errors/janus-error';
import { equal, isOurs, ok, rejects } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase, InvitationMethod } from '../types';

const seeded = invitation({ id: '00000000-0000-7000-8000-000000000001' });
const when = new Date('2026-09-01T00:00:00.000Z');

/**
 * For each method, a store that cannot answer must **reject** — never `null`,
 * `false`, `0` or an empty page. An invitation store that answers `null` for
 * an outage tells an invitee that a valid code does not exist; one that
 * answers `false` for an insert tells the inviter the address is taken.
 */
function outage(
	method: InvitationMethod,
	call: (store: InvitationStore) => Promise<unknown>,
	after?: (store: InvitationStore) => Promise<void>,
): InvitationCase {
	return {
		id: `outage.${method}`,
		group: 'outage',
		name: `invitations.${method} rejects when the store cannot answer — never null, false, 0 or an empty page`,
		needs: 'faults',
		async run({ store, faults }) {
			await store.insertInvitation(seeded);
			await faults?.fail(method);

			const error = await rejects(
				call(store),
				`invitations.${method} under an outage should reject`,
			);
			if (
				error instanceof JanusError ||
				(error as { name?: unknown })?.name === 'StoreFailure'
			) {
				isOurs(
					error,
					StoreFailure,
					'StoreFailure',
					`invitations.${method} under an outage`,
				);
			}
			ok(
				(error as { code?: unknown } | null)?.code !== 'NOT_FOUND',
				`invitations.${method} under an outage rejected with NOT_FOUND: an outage is never an absence`,
			);
			await after?.(store);
		},
	};
}

/** A case about an optional method: passes for a store that does not have it. */
function optional(invitationCase: InvitationCase): InvitationCase {
	const method = invitationCase.id.slice('outage.'.length) as InvitationMethod;
	return {
		...invitationCase,
		async run(context) {
			if (context.store[method] === undefined) return;
			await invitationCase.run(context);
		},
	};
}

/** A rejected write is one that did nothing. */
const unchanged = async (store: InvitationStore) =>
	equal(
		await store.findInvitation(seeded.id),
		seeded,
		'a rejected write should have changed nothing',
	);

export const invitationOutageCases: readonly InvitationCase[] = [
	outage('insertInvitation', (store) => store.insertInvitation(invitation())),
	outage('findInvitation', (store) => store.findInvitation(seeded.id)),
	outage('findInvitationByCodeHash', (store) =>
		store.findInvitationByCodeHash(seeded.codeHash),
	),
	outage('listScopeInvitations', (store) =>
		store.listScopeInvitations(seeded.scope, {
			status: null,
			first: 10,
			after: null,
		}),
	),
	outage('countPendingInvitations', (store) =>
		store.countPendingInvitations(seeded.scope, when),
	),
	outage(
		'updateInvitation',
		(store) =>
			store.updateInvitation(seeded.id, 0, {
				updatedAt: when,
				status: 'revoked',
				revokedAt: when,
			}),
		unchanged,
	),
	outage(
		'deleteScopeInvitations',
		(store) => store.deleteScopeInvitations(seeded.scope),
		async (store) =>
			equal(
				(await store.findInvitation(seeded.id))?.id,
				seeded.id,
				'a rejected deletion should have deleted nothing',
			),
	),
	optional(
		outage('deleteExpiredInvitations', (store) =>
			(
				store.deleteExpiredInvitations as NonNullable<
					typeof store.deleteExpiredInvitations
				>
			)(new Date('2100-01-01T00:00:00.000Z')),
		),
	),
	optional(
		outage('countScopeInvitations', (store) =>
			(
				store.countScopeInvitations as NonNullable<
					typeof store.countScopeInvitations
				>
			)(seeded.scope, { status: null, role: null, ref: null, lapsed: null }),
		),
	),
	optional(
		outage('findPendingInvitation', (store) =>
			(
				store.findPendingInvitation as NonNullable<
					typeof store.findPendingInvitation
				>
			)(seeded.scope, 'someone@example.com'),
		),
	),
];
