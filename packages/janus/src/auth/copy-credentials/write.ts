/**
 * The writes of `copyCredentials`: decided by the plan, nothing is checked
 * here but races. A race is a `CopyCredentialsRefusal` too. `write` keeps a
 * `Written` ledger of what is stored on the target and not withdrawn, from
 * which `copyCredentials` says (`afterWrite`, the partial report and event)
 * what a failed run left behind.
 *
 * **Withdrawal scope**: a run withdraws only what it inserted itself, by
 * `(target.id, credential)` or `(target.id, provider, account)`, the owner
 * being part of the key, so a credential another user holds (a rival that won
 * the race) is never touched. A concurrent identical copy that inserted the
 * very same record for this target is withdrawn too if this run then fails:
 * a re-run puts it back.
 */

import { requirePasskeys } from '../passkeys/wiring';
import { blocked } from './holds';
import type { Plan } from './plan';
import { CopyCredentialsRefusal } from './refusal';
import { undoing } from './undoing';

const where = 'copyCredentials';

/** What a run has stored on the target and not withdrawn. */
export interface Written {
	/** The password and second factor go in one atomic write: both or neither. */
	user: boolean;
	passkeys: number;
	links: number;
}

export const nothingWritten = (): Written => ({
	user: false,
	passkeys: 0,
	links: 0,
});

export async function write(planned: Plan, written: Written): Promise<void> {
	const { context, target, type } = planned;
	const wrote = planned.password !== null || planned.secondFactor !== null;
	if (wrote) {
		// One atomic write under the version the plan read: a user who changed
		// meanwhile is a StoreConflict and nothing else is written.
		await context.store.users.updateUser(
			target.id,
			{
				updatedAt: context.clock.now(),
				...(planned.password === null ? {} : { password: planned.password }),
				...(planned.secondFactor === null
					? {}
					: { secondFactor: planned.secondFactor }),
			},
			target.version,
		);
		written.user = true;
	}
	const raced = (
		reason: ConstructorParameters<typeof CopyCredentialsRefusal>[0],
		message: string,
	) => new CopyCredentialsRefusal(reason, `${where}: ${message}`);

	if (planned.passkeys.length > 0) {
		const { settings, store } = requirePasskeys(context, where);
		const inserted: string[] = [];
		await undoing(
			async () => {
				for (const passkey of planned.passkeys) {
					const held = await store.insertPasskey(passkey);
					if (
						held.userId !== target.id ||
						held.publicKey !== passkey.publicKey
					) {
						throw raced(
							'passkey-held',
							'a passkey was registered to another user of the target instance meanwhile',
						);
					}
					inserted.push(passkey.credentialId);
					written.passkeys += 1;
				}
				// A second factor disabled, an address unproved or the user
				// gone while we wrote: nothing of the passkeys is kept.
				const refusal = blocked(
					await context.store.users.findUser(target.id),
					type,
					where,
					{ firstFactor: settings.firstFactor },
				);
				if (refusal !== null) throw refusal;
			},
			() =>
				inserted.map(async (credentialId) => {
					await store.deletePasskey(target.id, credentialId);
					written.passkeys -= 1;
				}),
		);
	}

	const links = context.store.socialLinks;
	if (planned.links.length > 0 && links !== undefined) {
		const inserted: { provider: string; accountId: string }[] = [];
		// One step, like the passkeys: a link held by another user at any
		// position, a store failing mid-loop, or a target that stopped being
		// proved or active once the links went in, withdraws every link this
		// run already inserted.
		await undoing(
			async () => {
				for (const link of planned.links) {
					const held = await links.insertSocialLink(link);
					if (held.userId !== target.id) {
						throw raced(
							'social-link-held',
							'a social account was linked to another user of the target instance meanwhile',
						);
					}
					inserted.push(link);
					written.links += 1;
				}
				const refusal = blocked(
					await context.store.users.findUser(target.id),
					type,
					where,
					false,
				);
				if (refusal !== null) throw refusal;
			},
			() =>
				inserted.map(async (link) => {
					await links.deleteSocialLink(
						target.id,
						link.provider,
						link.accountId,
					);
					written.links -= 1;
				}),
		);
	}
}
