/** `invitations.importHistory`: copies the old system's invitations in as history, once each, with no event, mail or code. */

import type { Context } from '../context';
import type { InvitationStore } from '../port/types';
import type {
	HistoryRefusal,
	ImportHistoryItem,
	ImportHistoryReport,
} from '../types';
import { findPending } from './find-pending';
import { checkHistoryRecord } from './history-input';

const WHERE = 'invitations.importHistory';
/** At most this many records per call: a bigger import is cut into calls. */
export const IMPORT_MAX = 1000;

type Settings = NonNullable<Context['config']['invitations']>;

/** `dryRun`, or a `TypeError` for options that are not `{ dryRun?: boolean }`. */
function dryRunOf(options: unknown): boolean {
	if (options === undefined) return false;
	if (
		typeof options !== 'object' ||
		options === null ||
		Array.isArray(options)
	) {
		throw new TypeError(`${WHERE}: options must be an object`);
	}
	const { dryRun } = options as { dryRun?: unknown };
	if (dryRun !== undefined && typeof dryRun !== 'boolean') {
		throw new TypeError(`${WHERE}: options.dryRun must be a boolean`);
	}
	return dryRun === true;
}

function refused(
	key: string | null,
	id: string | null,
	reason: HistoryRefusal,
	field?: string,
): ImportHistoryItem {
	return {
		key,
		id,
		outcome: 'refused',
		reason,
		...(field === undefined ? {} : { field }),
	};
}

export async function importHistory(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	records: unknown,
	options: unknown,
): Promise<ImportHistoryReport> {
	if (!Array.isArray(records)) {
		throw new TypeError(`${WHERE}: records must be an array`);
	}
	if (records.length > IMPORT_MAX) {
		throw new TypeError(`${WHERE}: at most ${IMPORT_MAX} records per call`);
	}
	const dryRun = dryRunOf(options);

	const items: ImportHistoryItem[] = [];
	// What this call has taken so far, so a repeat is refused before the store sees it.
	const keys = new Set<string>();
	const held = new Set<string>();
	for (const input of records as readonly unknown[]) {
		const checked = checkHistoryRecord(context, settings, input);
		if (!checked.ok) {
			items.push(
				refused(checked.key, checked.id, checked.reason, checked.field),
			);
			continue;
		}
		const { key, record } = checked;
		const keyed = JSON.stringify([record.scope, key]);
		if (keys.has(keyed)) {
			items.push(refused(key, record.id, 'duplicate-key'));
			continue;
		}
		keys.add(keyed);

		// The code hash derives from the scope and key alone, so it finds the record
		// whatever its `createdAt` was: the same id is `present`, another is a key
		// imported under a different `createdAt`.
		const known = await invitations.findInvitationByCodeHash(record.codeHash);
		if (known !== null) {
			items.push(
				known.id === record.id
					? { key, id: record.id, outcome: 'present' }
					: refused(key, known.id, 'key-taken'),
			);
			continue;
		}
		if (record.status === 'pending') {
			const place = JSON.stringify([record.scope, record.email]);
			const taken =
				held.has(place) ||
				(await findPending(invitations, record.scope, record.email)) !== null;
			if (taken) {
				items.push(refused(key, record.id, 'pending-held'));
				continue;
			}
			held.add(place);
		}
		// The store answers false only when a pending invitation took the place meanwhile.
		if (!dryRun && !(await invitations.insertInvitation(record))) {
			items.push(refused(key, record.id, 'pending-held'));
			continue;
		}
		items.push({ key, id: record.id, outcome: 'inserted' });
	}

	const count = (outcome: ImportHistoryItem['outcome']) =>
		items.filter((item) => item.outcome === outcome).length;
	return {
		dryRun,
		inserted: count('inserted'),
		present: count('present'),
		refused: count('refused'),
		items,
	};
}
