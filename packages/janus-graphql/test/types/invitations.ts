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
import type { YogaInitialContext } from 'graphql-yoga';
import { z } from 'zod';
import { can, invitationResolvers, type JanusContext } from '../../src/index';
import { setup } from '../harness';

const { access } = setup();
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

const withSeveralTypes = janus({
	users: {
		a: { schema: user, password: { login: 'email' } },
		b: { schema: user },
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
	invitations: {
		store: createMemoryInvitations(),
		type: ['a', 'b'],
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

	// 64. The stored invitation is only there for resend and revoke.
	invitationResolvers({
		auth: withInvitations,
		// @ts-expect-error — `subject.invitation` may be undefined.
		authorize: (_action, subject) => subject.invitation.invitedBy === 'x',
		answerCode: true,
	});

	// 65. The list arguments are typed: `limit` is a number.
	invitationResolvers({
		auth: withInvitations,
		authorize: (_action, subject) =>
			// @ts-expect-error — `page.limit` is a number, not a string.
			subject.page?.limit === '5',
		answerCode: true,
	});

	// 66. The issue input is typed: `role` is a string.
	invitationResolvers({
		auth: withInvitations,
		authorize: (_action, subject) =>
			// @ts-expect-error — `input.role` is a string, not a number.
			subject.input?.role === 1,
		answerCode: true,
	});

	// 67. The list order is the core's: `'asc'` or `'desc'`, not the SDL's enum.
	invitationResolvers({
		auth: withInvitations,
		authorize: (_action, subject) =>
			// @ts-expect-error — `page.order` is `'asc' | 'desc'`, not `'NEWEST'`.
			subject.page?.order === 'NEWEST',
		answerCode: true,
	});

	// 68. A hook's `ctx` typed as something that is not a context.
	invitationResolvers({
		auth: withInvitations,
		// @ts-expect-error — `ctx` is the GraphQL context, not a number.
		authorize: (_action, _subject, ctx: number) => ctx > 0,
		answerCode: true,
	});
}

type AppContext = YogaInitialContext &
	JanusContext<typeof withInvitations, typeof access>;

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
		invitationResolvers({
			auth: withInvitations,
			authorize: (_action, { input, invitation, page }) =>
				input?.role === 'admin' ||
				invitation?.invitedBy === 'x' ||
				page?.limit === 5,
			answerCode: true,
		}),
		// The hooks read the application's context, which `can(ctx, …)` needs.
		invitationResolvers({
			auth: withInvitations,
			authorize: (_action, { scope }, ctx: AppContext) =>
				can(ctx, 'view', { type: 'record', id: scope, doctorId: null }),
			sendInvitation: ({ code }, ctx: AppContext) => {
				void [code, ctx.janus];
			},
			describeScope: (scope, ctx: AppContext) =>
				ctx.janus ? { name: scope } : null,
			answerCode: true,
		}),
		// An instance whose invitations are for several user types.
		invitationResolvers({
			auth: withSeveralTypes,
			authorize,
			answerCode: true,
		}),
	];
}
