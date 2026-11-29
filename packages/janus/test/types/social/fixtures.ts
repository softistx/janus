/**
 * What `janus({ social })` refuses at COMPILE time, and what it lets through
 * — the instances the other files in this folder are written against. Checked
 * by `tsc --noEmit`, never run (see `../refusals.ts`).
 *
 * **Twenty-four plausible mistakes, twenty-four refused**, numbered `S1…`
 * across `mistakes.ts`, `step-up.ts`, `unverified-holder.ts` and
 * `satisfies-second-factor.ts`; the shapes that must keep compiling are in
 * `allowed.ts`. Add a case whenever the social surface gains something it
 * should refuse; never delete one to make a change pass.
 */

import { z } from 'zod';
import {
	createMemoryStores,
	janus,
	type SocialProvider,
} from '../../../src/index';

export const store = createMemoryStores();
export const request = new Headers();

export declare const idp: SocialProvider;

export const Patient = z.object({ email: z.email(), name: z.string() });
export const Staff = z.object({ username: z.string(), service: z.string() });

/** One type with social: the type is optional in a call. */
export const one = janus({
	user: Patient,
	store,
	social: { providers: { google: idp, github: idp } },
});

/** Two types with social, a third without: `type` is required, and only the first two. */
export const clinic = janus({
	users: {
		patient: {
			schema: Patient,
			social: {
				providers: { google: idp },
				signUp: (profile) => ({
					email: profile.email ?? '',
					name: profile.name ?? '',
				}),
			},
		},
		guest: { schema: Patient, social: { providers: { github: idp } } },
		staff: { schema: Staff },
	},
	store,
});

/** Social on nothing: `auth.social` does not exist. */
export const plain = janus({ user: Patient, store });

/** Providers known only at request time: any provider name is a call's. */
export const resolving = janus({
	user: Patient,
	store,
	social: { resolveProvider: async () => idp },
});

/** Literal providers and a resolver: the resolver's names widen `provider` to any string. */
export const mixed = janus({
	user: Patient,
	store,
	social: { providers: { google: idp }, resolveProvider: async () => idp },
});
