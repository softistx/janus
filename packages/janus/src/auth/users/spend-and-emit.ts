import type { Context } from '../context';
import { emit, type UserEventType } from '../events';
import type { EventExtras } from '../events/extras';
import type { TokenKind, UserRecord } from '../port/types';

/**
 * What a flow does once a user's e-mail or phone number moved: spends the
 * user's pending tokens of `kind` — asked from the value just left, so a move
 * back cannot revive them — then sends the event with what the write
 * replaced. The event goes from a `finally`, so an outage while spending
 * still reports the write that landed.
 */
export async function spendThenEmit(
	context: Context,
	kind: TokenKind,
	type: UserEventType,
	written: UserRecord,
	extras: EventExtras,
): Promise<void> {
	try {
		await context.store.tokens.spendUserTokens(
			written.id,
			kind,
			context.clock.now(),
		);
	} finally {
		await emit(context, type, written, written.updatedAt, extras);
	}
}
