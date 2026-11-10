/**
 * What the compiler refuses in the invitation surface, measured: each
 * `@ts-expect-error` below is a plausible mistake, and fails the typecheck
 * the day it compiles. The last block must keep compiling.
 */

import {
	createMemoryInvitations,
	createMemoryStores,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { z } from 'zod';
import { invitationResolvers } from '../../src/index';

const user = z.strictObject({ email: z.email(), name: z.string() });

const withInvitations = janus({
	user,
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	invitations: {
		store: createMemoryInvitations(),
		create: (invitation) => ({
			email: invitation.email,
			name: invitation.name,
		}),
		onAccepted: () => {},
	},
});

const withoutInvitations = janus({
	user,
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

const authorize = () => true;

export function invitations() {
	// 58. An instance whose `janus()` has no `invitations`.
	invitationResolvers({
		// @ts-expect-error — `auth.invitations` is absent: configure `invitations`.
		auth: withoutInvitations,
		authorize,
		answerCode: true,
	});

	// 59. No `auth` at all.
	// @ts-expect-error — `auth` is required: the resolvers call `auth.invitations`.
	invitationResolvers({ authorize, answerCode: true });

	// 60. No `authorize`: the core authorises nobody.
	// @ts-expect-error — `authorize` is required: it is the only guard.
	invitationResolvers({ auth: withInvitations, answerCode: true });

	// 61. A `device` of the wrong shape.
	invitationResolvers({
		auth: withInvitations,
		authorize,
		answerCode: true,
		// @ts-expect-error — `device` is `true` or the device cookie's options.
		device: 'yes',
	});

	// 62. An `authorize` that answers for an action that does not exist.
	invitationResolvers({
		auth: withInvitations,
		// @ts-expect-error — the actions are 'issue', 'resend', 'revoke' and 'list'.
		authorize: (action: 'delete') => action === 'delete',
		answerCode: true,
	});

	// 63. An inviter type the instance does not know.
	invitationResolvers({
		auth: withInvitations,
		authorize,
		answerCode: true,
		// @ts-expect-error — only the configured user types may be `inviterType`.
		inviterType: 'nurse',
	});
}

// ── And the shapes that MUST keep compiling ─────────────────────────────────

export function allowed() {
	return [
		invitationResolvers({ auth: withInvitations, authorize, answerCode: true }),
		invitationResolvers({
			auth: withInvitations,
			authorize: async (action, { user, scope }) =>
				action === 'list' && user.type === 'user' && scope.length > 0,
			sendInvitation: async ({ action, invitation, code }) => {
				void [action, invitation.email, code];
			},
			answerToken: true,
			device: true,
			inviterType: 'user',
		}),
	];
}
