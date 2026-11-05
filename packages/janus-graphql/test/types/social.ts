/**
 * What the compiler refuses in the social surface, measured: each
 * `@ts-expect-error` below is a plausible mistake, and fails the typecheck
 * the day it compiles. The last block must keep compiling.
 */

import {
	createMemoryStores,
	janus,
	type SocialProvider,
	scryptHasher,
} from '@softistx/janus';
import { z } from 'zod';
import { socialResolvers } from '../../src/index';

declare const google: SocialProvider;

const withSocial = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	social: { providers: { google } },
});

const withoutSocial = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

export function social() {
	// 44. An instance whose user types configure no `social`.
	// @ts-expect-error — `auth.social` is absent: configure `social` on a user type.
	socialResolvers({ auth: withoutSocial });

	// 45. No `auth` at all.
	// @ts-expect-error — `auth` is required: the resolvers call `auth.social`.
	socialResolvers({});
}

// ── And the shapes that MUST keep compiling ─────────────────────────────────

export function allowed() {
	return [
		socialResolvers({ auth: withSocial }),
		socialResolvers({ auth: withSocial, type: 'user' }),
	];
}
