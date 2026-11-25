/**
 * The second factor's account throttle: what `secondFactor.throttle` takes.
 * Cases 194–196 of the two hundred and twenty-three — see `fixtures.ts`. The
 * shapes that must keep compiling are at the end of this file.
 */

import { janus } from '../../../src/index';
import { hasher, Patient, store } from './fixtures';

const keys = [{ id: 'k1', key: `${'a'.repeat(43)}=` }] as const;

// ── 194. Turning the throttle on with true ───────────────────────────────────
// It is on by default; the option takes a limit, or false.
janus({
	user: Patient,
	password: { login: 'email' },
	store,
	hasher,
	// @ts-expect-error throttle is { attempts, window } or false
	secondFactor: { issuer: 'Clinic', keys, throttle: true },
});

// ── 195. A limit written as a string ─────────────────────────────────────────
janus({
	user: Patient,
	password: { login: 'email' },
	store,
	hasher,
	// @ts-expect-error attempts is a number
	secondFactor: { issuer: 'Clinic', keys, throttle: { attempts: '10' } },
});

// ── 196. A window that is not a duration ─────────────────────────────────────
janus({
	user: Patient,
	password: { login: 'email' },
	store,
	hasher,
	// @ts-expect-error '15 minutes' is not a Duration: '15m'
	secondFactor: { issuer: 'Clinic', keys, throttle: { window: '15 minutes' } },
});

// ── Allowed: a limit, a window, or false ───────────────────────────────────
janus({
	user: Patient,
	password: { login: 'email' },
	store,
	hasher,
	secondFactor: {
		issuer: 'Clinic',
		keys,
		throttle: { attempts: 6, window: '15m' },
	},
});
janus({
	user: Patient,
	password: { login: 'email' },
	store,
	hasher,
	secondFactor: { issuer: 'Clinic', keys, throttle: false },
});
