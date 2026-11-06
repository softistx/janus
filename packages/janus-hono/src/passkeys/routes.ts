/** The passkey routes: one named handler per route, assembled by `passkeyRoutes()`. */

import type { Authenticated } from '@softistx/janus';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { deviceOf } from '../device';
import { sendSession, session } from '../session';
import { bodyOf, textOf } from './body';
import type { PasskeyAuth, PasskeyRoutesOptions } from './types';

/** What every handler needs, resolved once by `passkeyRoutes()`. */
interface Wiring<A extends PasskeyAuth> {
	readonly auth: A;
	readonly options: PasskeyRoutesOptions;
	/** The session of the request, or `null`. */
	current(c: Context): Promise<Authenticated<{ readonly id: string }> | null>;
}

/**
 * The passkey routes, as a Hono sub-app to `route()` under a prefix. All are
 * JSON; the five behind `session()` answer 401 with no body to an anonymous
 * request:
 *
 * - `GET /` — the user's passkeys: `{ passkeys }`;
 * - `POST /registration-options` — `{ options, challenge, expiresAt }`;
 * - `POST /` — `{ challenge, response, name }`: registers, 201 with the
 *   passkey (fresh: `STEP_UP_REQUIRED` past the core's `freshWithin`);
 * - `POST /:credentialId/rename` — `{ name }`: 204, or 404;
 * - `DELETE /:credentialId` — 204, or 404 (fresh, like registering);
 * - `POST /sign-in` — `{ challenge, assertion }`, no session needed: answers
 *   a sign-in's second factor, sets the session cookie, `200 { id }`;
 * - `POST /step-up` and `POST /step-up/confirm` — behind `session()`, only
 *   when `auth.stepUp` exists: `{ challenge, options, expiresAt }`, then
 *   `{ challenge, assertion }` → 204.
 *
 * ```ts
 * app.route('/auth/passkeys', passkeyRoutes(auth));
 * app.onError(janusErrors());
 * ```
 *
 * Every refusal is thrown to `app.onError`: with `janusErrors()`,
 * `PASSKEY_INVALID` is 400, `PASSKEY_TAKEN` and `PASSKEY_LIMIT` 409,
 * `CODE_INVALID` 401 with `attemptsLeft`, `STORE_FAILED` 503.
 */
export function passkeyRoutes<const A extends PasskeyAuth>(
	auth: A,
	options: PasskeyRoutesOptions = {},
): Hono {
	const typeOption = options.type === undefined ? {} : { type: options.type };
	const wiring: Wiring<A> = {
		auth,
		options,
		current: (c) =>
			auth.authenticate(
				c.req.raw,
				options.type === undefined ? undefined : typeOption,
			) as Promise<Authenticated<{ readonly id: string }> | null>,
	};
	const signedIn: MiddlewareHandler =
		options.session ?? session(auth, { required: true, ...typeOption });

	const app = new Hono()
		.get('/', signedIn, listHandler(wiring))
		.post('/registration-options', signedIn, optionsHandler(wiring))
		.post('/', signedIn, registerHandler(wiring))
		.post('/sign-in', signInHandler(wiring))
		.post('/:credentialId/rename', signedIn, renameHandler(wiring))
		.delete('/:credentialId', signedIn, removeHandler(wiring));
	if (auth.stepUp !== undefined) {
		app
			.post('/step-up', signedIn, stepUpHandler(wiring))
			.post('/step-up/confirm', signedIn, stepUpConfirmHandler(wiring));
	}
	return app;
}

/** `GET /`: `{ passkeys }`. */
function listHandler<A extends PasskeyAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		return c.json({ passkeys: await wiring.auth.passkeys.list(current.user) });
	};
}

/** `POST /registration-options`: `{ options, challenge, expiresAt }`. */
function optionsHandler<A extends PasskeyAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		return c.json(await wiring.auth.passkeys.registrationOptions(current.user));
	};
}

/** `POST /`: registers the browser's credential, 201 with the passkey. */
function registerHandler<A extends PasskeyAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		const body = await bodyOf(c);
		const passkey = await wiring.auth.passkeys.register(
			current as Authenticated<never>,
			{
				challenge: textOf(body, 'challenge'),
				response: body['response'],
				name: textOf(body, 'name'),
			},
		);
		return c.json(passkey, 201);
	};
}

/** `POST /:credentialId/rename`: 204, or 404 for a passkey that is not the user's. */
function renameHandler<A extends PasskeyAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		const body = await bodyOf(c);
		const renamed = await wiring.auth.passkeys.rename(
			current.user,
			c.req.param('credentialId') ?? '',
			textOf(body, 'name'),
		);
		return c.body(null, renamed ? 204 : 404);
	};
}

/** `DELETE /:credentialId`: 204, or 404 for a passkey that is not the user's. */
function removeHandler<A extends PasskeyAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		const removed = await wiring.auth.passkeys.remove(
			current as Authenticated<never>,
			c.req.param('credentialId') ?? '',
		);
		return c.body(null, removed ? 204 : 404);
	};
}

/** `POST /sign-in`: answers `signIn`'s second factor, then the session cookie. */
function signInHandler<A extends PasskeyAuth>({ auth, options }: Wiring<A>) {
	return async (c: Context) => {
		const body = await bodyOf(c);
		const signedIn = await auth.secondFactor.confirmPasskey(
			textOf(body, 'challenge'),
			body['assertion'],
			options.device === undefined
				? undefined
				: { device: deviceOf(c, options.device) },
		);
		const user = sendSession(
			c,
			auth,
			signedIn,
			options.device === undefined ? {} : { device: options.device },
		);
		return options.onSignedIn === undefined
			? c.json({ id: user.id })
			: options.onSignedIn(c, signedIn);
	};
}

/** `POST /step-up`: `{ challenge, options, expiresAt }`. */
function stepUpHandler<A extends PasskeyAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		const issued = await wiring.auth.stepUp?.request(current.user, {
			via: 'passkey',
		});
		if (issued === undefined) return c.body(null, 404);
		return c.json({
			challenge: issued.challenge,
			options: issued.options,
			expiresAt: issued.expiresAt,
		});
	};
}

/** `POST /step-up/confirm`: stamps the request's session, 204. */
function stepUpConfirmHandler<A extends PasskeyAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const body = await bodyOf(c);
		await wiring.auth.stepUp?.confirmPasskey(
			c.req.raw,
			textOf(body, 'challenge'),
			body['assertion'],
		);
		return c.body(null, 204);
	};
}
