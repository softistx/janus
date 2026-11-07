/**
 * What the compiler refuses, measured: each `@ts-expect-error` below is a
 * plausible mistake, and fails the typecheck the day it compiles.
 */

import { bindJanus, passkeyRoutes } from '../../src/index';
import { setup as withoutPasskeys } from '../app';
import { severalTypes, setup as withPasskeys } from '../passkeys';

const { auth } = withPasskeys();
const plain = withoutPasskeys().auth;
const several = severalTypes().auth;

// What must keep compiling: no option is required.
passkeyRoutes(auth);
passkeyRoutes(auth, {
	type: 'user',
	device: { name: 'device' },
	onSignedIn: (c, signedIn) => c.json({ token: signedIn.token }),
});
bindJanus({ auth }).passkeyRoutes();
// Several user types: the surface is under the type named.
passkeyRoutes(several, { type: 'staff' });
bindJanus({ auth: several }).passkeyRoutes({ type: 'patient' });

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

// 5. Several user types, none named: the surface is under each type.
// @ts-expect-error — `type` is required when the passkeys live on `auth.<type>`.
passkeyRoutes(several);

// 6. A user type the instance does not know.
// @ts-expect-error — `auth.nurse` is absent: name a configured user type.
passkeyRoutes(several, { type: 'nurse' });

// 7. The same two refusals through `bindJanus()`.
// @ts-expect-error — the bound `passkeyRoutes` of several types requires `type`.
bindJanus({ auth: several }).passkeyRoutes();
// @ts-expect-error — `nurse` is no user type of the instance.
bindJanus({ auth: several }).passkeyRoutes({ type: 'nurse' });
