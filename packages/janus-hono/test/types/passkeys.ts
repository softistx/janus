/**
 * What the compiler refuses, measured: each `@ts-expect-error` below is a
 * plausible mistake, and fails the typecheck the day it compiles.
 */

import { bindJanus, passkeyRoutes } from '../../src/index';
import { setup as withoutPasskeys } from '../app';
import { setup as withPasskeys } from '../passkeys';

const { auth } = withPasskeys();
const plain = withoutPasskeys().auth;

// What must keep compiling: no option is required.
passkeyRoutes(auth);
passkeyRoutes(auth, {
	type: 'user',
	device: { name: 'device' },
	onSignedIn: (c, signedIn) => c.json({ token: signedIn.token }),
});
bindJanus({ auth }).passkeyRoutes();

// 1. An instance no user type configures `passkeys` on.
// @ts-expect-error — an auth with no `passkeys` has nothing for the routes to call.
passkeyRoutes(plain);

// 2. A bound instance without passkeys has no `passkeyRoutes`.
// @ts-expect-error — `passkeyRoutes` is absent from `bindJanus` of an auth without `passkeys`.
bindJanus({ auth: plain }).passkeyRoutes();

// 3. A device cookie the browser would refuse, named at the wrong case.
// @ts-expect-error — `sameSite` is Hono's capitalised union.
passkeyRoutes(auth, { device: { sameSite: 'lax' } });

// 4. An `onSignedIn` that answers nothing.
// @ts-expect-error — it must answer a `Response`.
passkeyRoutes(auth, { onSignedIn: () => undefined });
