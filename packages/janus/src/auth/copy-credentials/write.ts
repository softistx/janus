/**
 * The writes of `copyCredentials`: decided by the plan, nothing is checked
 * here but races. A race is a `CopyCredentialsRefusal` too, marked
 * `afterWrite` since earlier steps of the run have already written.
 */

import { requirePasskeys } from '../passkeys/wiring';
import { blocked } from './holds';
import type { Plan } from './plan';
import { CopyCredentialsRefusal } from './refusal';
import { undoing } from './undoing';

const where = 'copyCredentials';

export async function write(planned: Plan): Promise<void> {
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
	}
	const raced = (
		reason: ConstructorParameters<typeof CopyCredentialsRefusal>[0],
		message: string,
	) => new CopyCredentialsRefusal(reason, `${where}: ${message}`, true);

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
				inserted.map(async (credentialId) =>
					store.deletePasskey(target.id, credentialId),
				),
		);
	}

	const links = context.store.socialLinks;
	if (planned.links.length > 0 && links !== undefined) {
		const inserted: { provider: string; accountId: string }[] = [];
		for (const link of planned.links) {
			const held = await links.insertSocialLink(link);
			if (held.userId !== target.id) {
				throw raced(
					'social-link-held',
					'a social account was linked to another user of the target instance meanwhile',
				);
			}
			inserted.push(link);
		}
		// The same guard as the passkeys: a target that stopped being proved
		// or active while the links went in keeps none of this run's links.
		await undoing(
			async () => {
				const refusal = blocked(
					await context.store.users.findUser(target.id),
					type,
					where,
					false,
				);
				if (refusal !== null) throw refusal;
			},
			() =>
				inserted.map(async (link) =>
					links.deleteSocialLink(target.id, link.provider, link.accountId),
				),
		);
	}
}
