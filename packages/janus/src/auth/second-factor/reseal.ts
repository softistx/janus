import { isId } from '../../ids/id';
import { invalidCursor, MAX_PAGE_SIZE } from '../../pagination/cursor-page';
import type { ResolvedType } from '../config';
import type { Context } from '../context';
import { unlessVersionConflict } from '../outage';
import { seal, tryUnseal } from '../sealing';
import type { SecondFactorResealed } from '../types';
import { requireSettings } from './factor';

/** How many users a call visits when `batch` is absent. */
const DEFAULT_BATCH = 100;

/**
 * Seals the secrets of one page of users again under the first key: the step
 * between putting a new key first and dropping the old one, for the users who
 * do not sign in. A page of the type's users is read after `after`; each one
 * with a factor — active or waiting for its first code — whose secret is not
 * under the first key is rewritten, under the version it was read at, so a
 * writer that got there first is never overwritten (`skipped`: run again).
 * Nothing else of the record changes, and no event is sent.
 */
export async function resealSecrets(
	context: Context,
	type: ResolvedType,
	input:
		| { readonly batch?: number; readonly after?: string | null }
		| undefined,
	where: string,
): Promise<SecondFactorResealed> {
	const configured = requireSettings(
		context,
		where,
		'secrets are being sealed again',
	);
	const batch = input?.batch ?? DEFAULT_BATCH;
	if (!Number.isInteger(batch) || batch < 1) {
		throw new TypeError(`${where}: batch must be an integer of at least 1`);
	}
	const after = input?.after ?? null;
	if (after !== null && (typeof after !== 'string' || !isId(after))) {
		throw invalidCursor(where, String(after));
	}
	const { sealer } = configured;

	const page = await context.store.users.listUsers({
		type: type.name,
		after,
		limit: Math.min(batch, MAX_PAGE_SIZE),
	});
	let resealed = 0;
	let current = 0;
	let skipped = 0;
	let unreadable = 0;
	for (const record of page.items) {
		const factor = record.secondFactor;
		if (factor === null) continue;
		const opened = tryUnseal(sealer, factor.secret, record.id, where);
		if (opened === null) {
			unreadable++;
			continue;
		}
		if (opened.keyId === sealer.sealWith) {
			current++;
			continue;
		}
		const written = await unlessVersionConflict(
			context.store.users.updateUser(
				record.id,
				{
					updatedAt: context.clock.now(),
					secondFactor: {
						...factor,
						secret: seal(sealer, opened.plain, record.id),
					},
				},
				record.version,
			),
		);
		if (written === null) skipped++;
		else resealed++;
	}
	return {
		scanned: page.items.length,
		resealed,
		current,
		skipped,
		unreadable,
		nextCursor: page.nextCursor,
	};
}
