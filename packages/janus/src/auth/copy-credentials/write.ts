/** The writes of `copyCredentials`: decided by the plan, nothing is checked here but races. */

import { assertCanHold } from '../passkeys/registration-options';
import { requirePasskeys } from '../passkeys/wiring';
import type { Plan } from './plan';
import { CopyCredentialsRefusal } from './refusal';

const where = 'copyCredentials';

export async function write(planned: Plan): Promise<void> {
	const { context, target, type } = planned;
	if (planned.password !== null || planned.secondFactor !== null) {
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

	if (planned.passkeys.length > 0) {
		const { settings, store } = requirePasskeys(context, where);
		const inserted: string[] = [];
		let kept = false;
		try {
			for (const passkey of planned.passkeys) {
				const held = await store.insertPasskey(passkey);
				if (held.userId !== target.id || held.publicKey !== passkey.publicKey) {
					throw new CopyCredentialsRefusal(
						'passkey-held',
						`${where}: a passkey was registered to another user of the target instance meanwhile`,
					);
				}
				inserted.push(passkey.credentialId);
			}
			// A second factor disabled or an address changed while we wrote: the
			// same checks as registering one, then nothing is kept.
			const after = await context.store.users.findUser(target.id);
			if (after === null) {
				throw new CopyCredentialsRefusal(
					'target-missing',
					`${where}: the target user was removed meanwhile`,
				);
			}
			assertCanHold(after, type, where, settings.firstFactor);
			kept = true;
		} finally {
			if (!kept) {
				for (const credentialId of inserted) {
					await store.deletePasskey(target.id, credentialId);
				}
			}
		}
	}

	const links = context.store.socialLinks;
	for (const link of planned.links) {
		const held = await links?.insertSocialLink(link);
		if (held !== undefined && held.userId !== target.id) {
			throw new CopyCredentialsRefusal(
				'social-link-held',
				`${where}: a social account was linked to another user of the target instance meanwhile`,
			);
		}
	}
}
