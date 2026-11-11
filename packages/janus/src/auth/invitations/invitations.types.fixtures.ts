/**
 * What the specs of several invitation user types share: an instance with a
 * `staff` type that signs in with a password and a `guardian` type that has
 * none, and the invitations' store and events. Specs only.
 */

import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { fixedClock } from '../../time/clock';
import type { InvitationsConfig } from '../config';
import { janus } from '../janus';
import { createMemoryInvitations, createMemoryStores } from '../port/memory';
import type { InvitationStore } from '../port/types';
import type { InvitationEvent } from './events';

const fields = z.object({ email: z.email(), name: z.string() });

/** `staff` (a password) listed first, `guardian` (none) second; `types` lists others. */
export function setupTypes(
	options: {
		store?: InvitationStore;
		types?: readonly string[];
		secondFactor?: boolean;
		/** Proves the e-mail of the first user found by login, right after the lookup: a race with another proof. */
		proveAfterLookup?: boolean;
		beforeAccept?: InvitationsConfig['beforeAccept'];
		onAccepted?: InvitationsConfig['onAccepted'];
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 10, 8));
	const store = options.store ?? createMemoryInvitations();
	const events: InvitationEvent[] = [];
	const created: string[] = [];
	const stores = createMemoryStores();
	let armed = options.proveAfterLookup === true;
	const lookup = stores.users.findUserByLogin.bind(stores.users);
	stores.users.findUserByLogin = async (type, login) => {
		const found = await lookup(type, login);
		if (found !== null && armed) {
			armed = false;
			await auth.guardian.verifyEmail.proveFirst({ id: found.id });
		}
		return found;
	};
	const auth = janus({
		users: {
			staff: { schema: fields, password: { login: 'email' } },
			guardian: { schema: fields },
		},
		store: stores,
		hasher,
		clock,
		...(options.secondFactor
			? {
					secondFactor: {
						issuer: 'Org',
						keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
					},
				}
			: {}),
		invitations: {
			store,
			type: (options.types ?? ['staff', 'guardian']) as ['staff', 'guardian'],
			create: (invitation) => {
				created.push(invitation.type);
				return { email: invitation.email, name: invitation.name };
			},
			...(options.beforeAccept === undefined
				? {}
				: { beforeAccept: options.beforeAccept }),
			onAccepted: options.onAccepted ?? (async () => {}),
			events: (event) => {
				events.push(event);
			},
		},
	});
	return { auth, store, clock, events, created };
}
