/**
 * What the invitations' specs share: an instance wired with `invitations`, a
 * clock the spec drives, and the events the listener saw. Specs only.
 */

import { hasher, person } from '../../../test/auth';
import { mintId } from '../../ids/id';
import { fixedClock } from '../../time/clock';
import type { InvitationsConfig } from '../config';
import { janus } from '../janus';
import { createMemoryInvitations, createMemoryStores } from '../port/memory';
import type { InvitationStore, JanusStores } from '../port/types';
import type { Invitation } from '../types';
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
		create?: (invitation: Invitation) => Record<string, unknown>;
		beforeAccept?: InvitationsConfig['beforeAccept'];
		onAccepted?: InvitationsConfig['onAccepted'];
		secondFactor?: boolean;
		devices?: boolean;
		stores?: JanusStores;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 10, 8));
	const store = options.store ?? createMemoryInvitations();
	const events: InvitationEvent[] = [];
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store: options.stores ?? createMemoryStores(),
		hasher,
		clock,
		...(options.devices
			? {
					devices: {
						keys: [{ id: 'd1', key: Buffer.alloc(32, 2).toString('base64') }],
					},
				}
			: {}),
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
			create:
				options.create ??
				((invitation) => ({ email: invitation.email, name: invitation.name })),
			...(options.beforeAccept === undefined
				? {}
				: { beforeAccept: options.beforeAccept }),
			onAccepted: options.onAccepted ?? (async () => {}),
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
