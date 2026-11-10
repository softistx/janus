/**
 * What the compiler refuses in the second-factor surface, measured: each
 * `@ts-expect-error` below is a plausible mistake, and fails the typecheck
 * the day it compiles. The last block must keep compiling.
 */

import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import { z } from 'zod';
import {
	secondFactorResolvers,
	secondFactorViewerFields,
} from '../../src/index';

const keys = [{ id: 'k1', key: 'a'.repeat(44) }] as const;

const withFactor = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	secondFactor: { issuer: 'Clinic', keys },
});

const withoutFactor = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

const several = janus({
	users: {
		patient: {
			schema: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
		},
		staff: {
			schema: z.strictObject({ username: z.string() }),
			password: { login: 'username' },
		},
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
	secondFactor: { issuer: 'Clinic', keys },
});

export function secondFactor() {
	// 51. An instance whose `janus()` was given no `secondFactor`.
	// @ts-expect-error — `auth.secondFactor` is absent: configure `secondFactor`.
	secondFactorResolvers({ auth: withoutFactor });

	// 52. A freshness window as a bare number, which would be milliseconds.
	// @ts-expect-error — `freshWithin` is a duration with its unit, such as '10m'.
	secondFactorResolvers({ auth: withFactor, freshWithin: 600 });

	// 53. A duration spelled out.
	// @ts-expect-error — `'10 minutes'` is not a duration: use '10m'.
	secondFactorResolvers({ auth: withFactor, freshWithin: '10 minutes' });

	// 54. Several user types, none named: the surface is under each type.
	// @ts-expect-error — `type` is required when the surface lives on `auth.<type>`.
	secondFactorResolvers({ auth: several });

	// 55. A user type the instance does not know.
	// @ts-expect-error — `auth.nobody` is absent: name a configured user type.
	secondFactorResolvers({ auth: several, type: 'nobody' });

	// 56. A `device` of the wrong shape.
	// @ts-expect-error — `device` is `true` or the device cookie's options.
	secondFactorResolvers({ auth: withFactor, device: 'yes' });

	// 57. The viewer fields on an instance with no second factor.
	// @ts-expect-error — the same surface is required as for the resolvers.
	secondFactorViewerFields({ auth: withoutFactor });
}

// ── And the shapes that MUST keep compiling ─────────────────────────────────

export function allowed() {
	return [
		secondFactorResolvers({ auth: withFactor }),
		secondFactorResolvers({
			auth: withFactor,
			freshWithin: '10m',
			device: true,
			answerToken: true,
		}),
		secondFactorResolvers({ auth: several, type: 'staff' }),
		secondFactorViewerFields({ auth: withFactor }),
	];
}
