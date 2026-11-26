import type { Context } from './context';
import { emit } from './events';
import { removeAllPasskeys } from './passkeys/remove-all';
import type { UserRecord } from './port/types';

/** What the first-proof write took from the account, read inside the write. */
export interface FirstProofDrops {
	readonly password: boolean;
	readonly secondFactor: boolean;
	readonly formerAvatarId: string | null;
}

/**
 * Reports what the write did: the proof itself, then each thing it dropped.
 * Called from a `finally`, so an outage ending the sessions still reports a
 * write a retry would not make again.
 */
export async function announceFirstProof(
	context: Context,
	channel: 'email' | 'phone',
	proved: UserRecord,
	drops: FirstProofDrops,
): Promise<void> {
	await emit(
		context,
		channel === 'email' ? 'user.emailVerified' : 'user.phoneVerified',
		proved,
		proved.updatedAt,
	);
	if (drops.password) {
		await emit(context, 'user.passwordChanged', proved, proved.updatedAt, {
			first: false,
		});
	}
	if (drops.secondFactor) {
		await emit(context, 'user.secondFactorDisabled', proved, proved.updatedAt);
	}
	if (drops.formerAvatarId !== null) {
		await emit(context, 'user.avatarRemoved', proved, proved.updatedAt, {
			formerAvatarId: drops.formerAvatarId,
		});
	}
}

/**
 * Whether or not a factor was active: a passkey is only legitimate beside
 * one, and a squatter's must not outlive this proof. An outage here still
 * leaves the sweep below, then the one at activation.
 */
export async function removeSquatterPasskeys(
	context: Context,
	proved: UserRecord,
): Promise<void> {
	try {
		await removeAllPasskeys(context, proved, proved.updatedAt);
	} finally {
		if (context.config.passkeys !== null) {
			await context.store.passkeys?.deleteUserPasskeys(proved.id);
		}
	}
}
