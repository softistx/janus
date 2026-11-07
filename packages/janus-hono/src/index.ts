/**
 * `@softistx/janus-hono` — `@softistx/janus` in a Hono app.
 *
 * - `session(auth, options?)` — middleware: `c.var.user` and `c.var.session`
 *   on every request, a 401 where a user is required, the renewed cookie sent
 *   again;
 * - `session(auth, { apiKey: true })` also accepts an API key: `c.var.principal`
 *   and `c.var.apiKey` say which one it was;
 * - `fresh(maxAge, options?)` — middleware, behind `session(auth)`: the
 *   route runs only for a session that proved who it is less than `maxAge`
 *   ago, `STEP_UP_REQUIRED` otherwise (always, for an API key);
 * - `sendSession(c, auth, signedIn, options?)` and `signOut(c, auth)` — the
 *   cookie, set and cleared; `sendSession` answers the user, and sets the
 *   device cookie when the sign-in answered a `deviceToken`;
 * - `deviceOf(c, options?)` — the device token the request's cookie holds,
 *   or `null`: what a sign-in takes as `device`;
 * - `permission(access, permission, type, load)` — middleware: the route runs
 *   only if the subject holds the permission on the object `load` answers,
 *   and gets that object as `c.var.object`; `byParam(name, find)` is a `load`
 *   reading one path parameter;
 * - `socialRoutes(auth, { onSecondFactor, … })` — a sub-app: sign in, sign up
 *   and link accounts through an external provider (redirect, callback,
 *   unlink), refusals as `?socialError=<code>` redirects;
 * - `passkeyRoutes(auth, options?)` — a sub-app: register, list, rename and
 *   remove passkeys, answer a sign-in's second factor and a step-up with one,
 *   all JSON;
 * - `provide({ auth, access })` — the instances on the context, for a route
 *   that writes users or tuples;
 * - `janusErrors({ report?, fallback? })` — `app.onError`: every `JanusError`
 *   as its status, `STORE_FAILED` as 503 and never as 401 or 403; `report`
 *   sees the 5xx ones first.
 *
 * - `bindJanus({ auth, access })` — the functions above with the instances
 *   bound once: `j.session()`, `j.permission('view', 'record', load)`, …
 *
 * It defines no error class: what it lets through is `@softistx/janus`'s own.
 */

export {
	type Bindable,
	type Bound,
	type BoundAuth,
	type BoundPasskeys,
	type BoundPermission,
	type BoundSession,
	type BoundSocial,
	bindJanus,
} from './bind';
export { DEVICE_COOKIE, type DeviceCookieOptions, deviceOf } from './device';
export {
	bodyOf,
	type JanusErrorsOptions,
	janusErrors,
	statusOf,
} from './errors';
export { type FreshOptions, fresh } from './fresh';
export {
	type PasskeyAuth,
	type PasskeyRoutesOptions,
	type PasskeySurface,
	type PasskeysSurface,
	type PasskeyTypeApi,
	type PasskeyTypeNames,
	passkeyRoutes,
	type StepUpPasskeySurface,
} from './passkeys';
export {
	byParam,
	type ObjectData,
	type PermissionOptions,
	permission,
} from './permission';
export { type Instances, provide } from './provide';
export {
	type PrincipalEnv,
	type SendSessionOptions,
	type SessionEnv,
	type SessionOptions,
	sendSession,
	session,
	signOut,
	type UserOfAuth,
} from './session';
export {
	type SecondFactorOf,
	type SocialAuth,
	type SocialRoutesOptions,
	type SocialSurface,
	socialRoutes,
} from './social';
