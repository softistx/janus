/**
 * What the invitations' specs share: an instance wired with `invitations`, a
 * clock the spec drives, and the events the listener saw. Specs only.
 */

import { hasher, person } from '../../../test/auth';
import { mintId } from '../../ids/id';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryInvitations, createMemoryStores } from '../port/memory';
import type { InvitationStore } from '../port/types';
import type { InvitationEvent, InvitationEventListener } from './events';

export const MINUTE = 60_000;
export const DAY = 86_400_000;

/** The user who sends invitations. */
export const inviter = mintId();

/** One user type, invitations of the default seven days, and a clock the spec drives. */
export function setup(
	options: {
		store?: InvitationStore;
		maxPending?: number;
		listener?: InvitationEventListener;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 10, 8));
	const store = options.store ?? createMemoryInvitations();
	const events: InvitationEvent[] = [];
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher,
		clock,
		invitations: {
			store,
			create: () => ({}),
			onAccepted: async () => {},
			events:
				options.listener ??
				((event) => {
					events.push(event);
				}),
			...(options.maxPending === undefined
				? {}
				: { maxPending: options.maxPending }),
		},
	});
	return { auth, store, clock, events };
}

/** An `issue` input for `email` in `scope`, the rest as a spec rarely cares. */
export function invite(email: string, scope = 'org-1') {
	return {
		scope,
		email,
		name: 'Grace',
		role: 'member',
		invitedBy: inviter,
	};
}
