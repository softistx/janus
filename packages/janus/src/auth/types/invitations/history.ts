/**
 * Invitation history: the records `invitations.importHistory` takes from the
 * application's old system, and the report it answers.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { UserRef } from '../user';
import type { IssueType } from './issue-type';

/** What every imported record carries, whatever its status. */
interface HistoryBase {
	/**
	 * The application's own id of the invitation (1 to 100 characters),
	 * **unique within the scope**. The janus id is derived from it, so
	 * importing the same record again finds it.
	 */
	readonly key: string;
	readonly scope: string;
	readonly email: string;
	readonly name: string;
	readonly role: string;
	readonly createdAt: Date;
	readonly locale?: string | null;
	readonly ref?: string | null;
	/** A user or a user id, or `null` (the default) for the system. */
	readonly invitedBy?: UserRef | null;
	/** Default `createdAt` plus `invitations.lifetime`. */
	readonly expiresAt?: Date;
	/** Default: the date the status was reached, else `createdAt`. */
	readonly updatedAt?: Date;
}

/** A record that was accepted: `acceptedAt` is required. */
interface HistoryAccepted extends HistoryBase {
	readonly status: 'accepted';
	readonly acceptedAt: Date;
	/** The janus user id of whoever accepted it, or `null` (the default) when no such user exists. */
	readonly acceptedBy?: string | null;
}

/** A record that was revoked: `revokedAt` is required. */
interface HistoryRevoked extends HistoryBase {
	readonly status: 'revoked';
	readonly revokedAt: Date;
	/** The janus user id of whoever revoked it, or `null` (the default). */
	readonly revokedBy?: string | null;
}

/** A record that was never answered and whose `expiresAt` has passed. A live one is refused. */
interface HistoryPending extends HistoryBase {
	readonly status: 'pending';
}

/**
 * One invitation of the application's old system, in the shape
 * `invitations.importHistory` takes. `type` is one of `invitations.type`,
 * required with several types, as for `issue`.
 */
export type HistoryRecord<Type extends string = string> = (
	| HistoryAccepted
	| HistoryRevoked
	| HistoryPending
) &
	IssueType<Type>;

/** The options of `invitations.importHistory`. */
export interface ImportHistoryOptions {
	/** Check and report, and write nothing. Run it first. Default `false`. */
	readonly dryRun?: boolean;
}

/** Why a record was not imported. `invalid` names the `field`. */
export type HistoryRefusal =
	| 'invalid'
	| 'unknown-type'
	| 'live-pending'
	| 'pending-held'
	| 'duplicate-key'
	| 'key-taken';

/**
 * What became of one record. `inserted` is "would be inserted" in a dry run;
 * `present` is a record that was imported before.
 */
export type ImportHistoryItem =
	| {
			readonly key: string | null;
			readonly id: string;
			readonly outcome: 'inserted' | 'present';
	  }
	| {
			readonly key: string | null;
			readonly id: string | null;
			readonly outcome: 'refused';
			readonly reason: HistoryRefusal;
			/** The field of a record that is `invalid`. */
			readonly field?: string;
	  };

/** What `invitations.importHistory` answers, with one item per record, in order. */
export interface ImportHistoryReport {
	readonly dryRun: boolean;
	readonly inserted: number;
	readonly present: number;
	readonly refused: number;
	readonly items: readonly ImportHistoryItem[];
}
