/**
 * Importing invitation history: a record whose status lacks its date, an
 * unknown status, a `dryRun` that is no boolean, a record with no `key` and a
 * `type` that is none of the listed, and a `createdAt` that is a string. Cases 165–171 of the one hundred and
 * ninety-eight — see `fixtures.ts`. The shapes that must keep compiling are at
 * the end.
 */

import { z } from 'zod';
import { createMemoryInvitations, janus } from '../../../src/index';
import { hasher, Patient, store } from './fixtures';

const block = {
	store: createMemoryInvitations(),
	create: () => ({}),
	onAccepted: async () => {},
};

const single = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store,
	hasher,
	invitations: block,
});

const listed = janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		guest: { schema: z.object({ email: z.email() }) },
	},
	store,
	hasher,
	invitations: { ...block, type: ['patient', 'guest'] },
});

const at = new Date();
const common = {
	key: 'old-1',
	scope: 's',
	email: 'a@b.c',
	name: 'A',
	role: 'r',
	createdAt: at,
} as const;

// ── 165. An accepted record without `acceptedAt` ────────────────────────────
void single.invitations.importHistory([
	// @ts-expect-error an accepted record says when it was accepted
	{ ...common, status: 'accepted' },
]);

// ── 166. A revoked record without `revokedAt` ───────────────────────────────
void single.invitations.importHistory([
	// @ts-expect-error a revoked record says when it was revoked
	{ ...common, status: 'revoked' },
]);

// ── 167. A status that is none of the three ─────────────────────────────────
void single.invitations.importHistory([
	// @ts-expect-error "expired" is not a status of the history
	{ ...common, status: 'expired' },
]);

// ── 168. A `dryRun` that is no boolean ──────────────────────────────────────
// @ts-expect-error dryRun is true or false
void single.invitations.importHistory([], { dryRun: 'yes' });

// ── 169. A record without its `key` ─────────────────────────────────────────
void single.invitations.importHistory([
	// @ts-expect-error the key is what makes a re-run find the record again
	{
		scope: 's',
		email: 'a@b.c',
		name: 'A',
		role: 'r',
		createdAt: at,
		status: 'pending',
	},
]);

// ── 170. A `type` that is none of the listed ────────────────────────────────
void listed.invitations.importHistory([
	// @ts-expect-error "nurse" is none of the listed types
	{ ...common, status: 'revoked', revokedAt: at, type: 'nurse' },
]);

// ── 171. A `createdAt` that is a string ─────────────────────────────────────
void single.invitations.importHistory([
	// @ts-expect-error createdAt is a Date, not an ISO string
	{ ...common, createdAt: '2026-01-01', status: 'revoked', revokedAt: at },
]);

/** What must keep compiling: no refusal lives below. */
async function allowedHistory() {
	await single.invitations.importHistory([
		{ ...common, status: 'accepted', acceptedAt: at, acceptedBy: null },
		{ ...common, key: 'old-2', status: 'revoked', revokedAt: at },
		{ ...common, key: 'old-3', status: 'pending', expiresAt: at },
	]);
	await single.invitations.importHistory([], { dryRun: true });
	await listed.invitations.importHistory([
		{ ...common, status: 'accepted', acceptedAt: at, type: 'guest' },
	]);
}
void allowedHistory;
