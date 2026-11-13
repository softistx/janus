/**
 * What the compiler refuses in the API key surface, measured: each
 * `@ts-expect-error` below is a plausible mistake, and fails the typecheck
 * the day it compiles. The last block must keep compiling.
 */

import {
	createMemoryApiKeys,
	createMemoryStores,
	janus,
	scryptHasher,
} from '@softistx/janus';
import type { YogaInitialContext } from 'graphql-yoga';
import { z } from 'zod';
import { apiKeysResolvers, type JanusContext } from '../../src/index';

const user = z.strictObject({ email: z.email(), name: z.string() });

const withKeys = janus({
	user,
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	apiKeys: {
		store: createMemoryApiKeys(),
		prefix: 'ak_',
		lifetimes: ['30d', '90d', '365d'],
	},
});

const withoutKeys = janus({
	user,
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

const allow = () => true;
const authorize = { create: allow, list: allow, revoke: allow };
const lifetimes = { days: [30, 90, 365], default: 90 } as const;

export function apiKeys() {
	// 68. An instance whose `janus()` has no `apiKeys`.
	apiKeysResolvers({
		// @ts-expect-error — `auth.apiKeys` is absent: configure `apiKeys`.
		auth: withoutKeys,
		lifetimes,
		authorize,
	});

	// 69. No `auth` at all.
	// @ts-expect-error — `auth` is required: the resolvers call `auth.apiKeys`.
	apiKeysResolvers({ lifetimes, authorize });

	// 70. No `authorize`: the core authorises nobody.
	// @ts-expect-error — `authorize` is required: it is the only guard.
	apiKeysResolvers({ auth: withKeys, lifetimes });

	// 71. An `authorize` without one of its three hooks.
	apiKeysResolvers({
		auth: withKeys,
		lifetimes,
		// @ts-expect-error — `revoke` is required beside `create` and `list`.
		authorize: { create: allow, list: allow },
	});

	// 72. No lifetime to choose from.
	apiKeysResolvers({
		auth: withKeys,
		// @ts-expect-error — `days` lists at least one lifetime.
		lifetimes: { days: [], default: 90 },
		authorize,
	});

	// 73. A hook that answers something else than a boolean.
	apiKeysResolvers({
		auth: withKeys,
		lifetimes,
		// @ts-expect-error — a hook answers `true` or `false`, not a role.
		authorize: { ...authorize, create: () => 'admin' },
	});

	// 74. A `bound` that answers an id instead of the object.
	apiKeysResolvers({
		auth: withKeys,
		lifetimes,
		authorize,
		// @ts-expect-error — `bound` answers `{ type, id }` or `null`.
		bound: (asked: string | null) => asked,
	});

	// 75. The stored key is absent for an id that names none.
	apiKeysResolvers({
		auth: withKeys,
		lifetimes,
		authorize: {
			...authorize,
			// @ts-expect-error — `subject.key` may be undefined.
			revoke: (subject) => subject.key.userId === subject.user.id,
		},
	});

	// 76. The list arguments are typed: `limit` is a number.
	apiKeysResolvers({
		auth: withKeys,
		lifetimes,
		authorize: {
			...authorize,
			list: (subject) =>
				// @ts-expect-error — `page.limit` is a number, not a string.
				subject.page.limit === '5',
		},
	});
}

// ── And the shapes that MUST keep compiling ─────────────────────────────────

type AppContext = YogaInitialContext & JanusContext<typeof withKeys>;

export function allowed() {
	return [
		apiKeysResolvers({ auth: withKeys, lifetimes, authorize }),
		// The hooks read the application's context, and `bound` names the object.
		apiKeysResolvers({
			auth: withKeys,
			lifetimes: { days: [90], default: 90 },
			authorize: {
				create: async ({ input, bound }, ctx: AppContext) =>
					(await ctx.janus.user()) !== null &&
					bound !== null &&
					(input.scopes?.length ?? 0) < 5,
				list: ({ every, page }) => !every || page.limit === 5,
				revoke: ({ key, own }) => own === true || key?.bound !== null,
			},
			bound: async (asked, ctx: AppContext) =>
				asked === null || (await ctx.janus.user()) === null
					? null
					: { type: 'workspace', id: asked },
		}),
	];
}
