/** The passkey routes: one named handler per route, assembled by `passkeyRoutes()`. */

import type { Authenticated } from '@softistx/janus';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { deviceOf } from '../device';
import { noStore } from '../no-store';
import { sendSession, session } from '../session';
import { bodyOf, textOf } from './body';
import type {
	PasskeyAuth,
	PasskeyRoutesOptions,
	PasskeySurface,
	PasskeyTypeApi,
	StepUpPasskeySurface,
} from './types';

/** What every handler needs, resolved once by `passkeyRoutes()`. */
interface Wiring {
	readonly auth: PasskeyAuth;
	/** The surface of the user type: the instance itself with one type, `auth[type]` with several. */
	readonly api: PasskeyTypeApi;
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
 * - `POST /registration-options` — `{ options, challenge, expiresAt }`
 *   (`Cache-Control: no-store`, as `POST /step-up`: the challenge is single-use);
 * - `POST /` — `{ challenge, response, name }`: registers, 201 with the
 *   passkey (fresh: `STEP_UP_REQUIRED` past the core's `freshWithin`);
 * - `POST /:credentialId/rename` — `{ name }`: 204, or 404;
 * - `DELETE /:credentialId` — 204, or 404 (fresh, like registering);
 * - `POST /sign-in` — `{ challenge, assertion }`, no session needed: answers
 *   a sign-in's second factor, sets the session cookie, `200 { id }`;
 * - `POST /step-up` and `POST /step-up/confirm` — behind `session()`:
 *   `{ challenge, options, expiresAt }`, then `{ challenge, assertion }` →
 *   204, or 409 when the user cannot step up by passkey.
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
export function passkeyRoutes<
	A extends PasskeyAuth,
	const T extends string = never,
>(auth: A & PasskeySurface<T>, options: PasskeyRoutesOptions<T> = {}): Hono {
	const typeOption = options.type === undefined ? {} : { type: options.type };
	const api = apiOf(auth, options.type);
	const wiring: Wiring = {
		auth,
		api,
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
	const { stepUp } = api;
	if (stepUp !== undefined) {
		app
			.post('/step-up', signedIn, stepUpHandler(wiring, stepUp))
			.post('/step-up/confirm', signedIn, stepUpConfirmHandler(stepUp));
	}
	return app;
}

/** The surface of the user type: the instance itself with one type, `auth[type]` with several. */
function apiOf(auth: PasskeyAuth, type: string | undefined): PasskeyTypeApi {
	const top = auth as unknown as Partial<PasskeyTypeApi>;
	// One user type puts the surface on `auth`; several, under the type's name.
	const holder: Partial<PasskeyTypeApi> | undefined =
		type === undefined || top.passkeys !== undefined
			? top
			: (
					auth as unknown as Record<string, Partial<PasskeyTypeApi> | undefined>
				)[type];
	if (
		holder?.passkeys === undefined ||
		holder.secondFactor?.confirmPasskey === undefined
	) {
		throw new TypeError(
			type === undefined
				? 'passkeyRoutes(): auth has no passkeys — give janus() `passkeys` and a `secondFactor`; with several user types, name the one with `type`'
				: `passkeyRoutes(): auth.${type} has no passkeys — give janus() \`passkeys\` and a \`secondFactor\`, and name a user type that exists`,
		);
	}
	return holder as PasskeyTypeApi;
}

/** `GET /`: `{ passkeys }`. */
function listHandler(wiring: Wiring) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		return c.json({ passkeys: await wiring.api.passkeys.list(current.user) });
	};
}

/** `POST /registration-options`: `{ options, challenge, expiresAt }`. */
function optionsHandler(wiring: Wiring) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		noStore(c);
		return c.json(await wiring.api.passkeys.registrationOptions(current.user));
	};
}

/** `POST /`: registers the browser's credential, 201 with the passkey. */
function registerHandler(wiring: Wiring) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		const body = await bodyOf(c);
		const passkey = await wiring.api.passkeys.register(current, {
			challenge: textOf(body, 'challenge'),
			response: body['response'],
			name: textOf(body, 'name'),
		});
		return c.json(passkey, 201);
	};
}

/** `POST /:credentialId/rename`: 204, or 404 for a passkey that is not the user's. */
function renameHandler(wiring: Wiring) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		const body = await bodyOf(c);
		const renamed = await wiring.api.passkeys.rename(
			current.user,
			c.req.param('credentialId') ?? '',
			textOf(body, 'name'),
		);
		return c.body(null, renamed ? 204 : 404);
	};
}

/** `DELETE /:credentialId`: 204, or 404 for a passkey that is not the user's. */
function removeHandler(wiring: Wiring) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		const removed = await wiring.api.passkeys.remove(
			current,
			c.req.param('credentialId') ?? '',
		);
		return c.body(null, removed ? 204 : 404);
	};
}

/** `POST /sign-in`: answers `signIn`'s second factor, then the session cookie. */
function signInHandler({ auth, api, options }: Wiring) {
	return async (c: Context) => {
		const body = await bodyOf(c);
		const signedIn = await api.secondFactor.confirmPasskey(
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
function stepUpHandler(wiring: Wiring, stepUp: StepUpPasskeySurface) {
	return async (c: Context) => {
		const current = await wiring.current(c);
		if (current === null) return c.body(null, 401);
		const issued = await stepUp.request(current.user, { via: 'passkey' });
		noStore(c);
		return c.json({
			challenge: issued.challenge,
			options: issued.options,
			expiresAt: issued.expiresAt,
		});
	};
}

/** `POST /step-up/confirm`: stamps the request's session, 204. */
function stepUpConfirmHandler(stepUp: StepUpPasskeySurface) {
	return async (c: Context) => {
		const body = await bodyOf(c);
		await stepUp.confirmPasskey(
			c.req.raw,
			textOf(body, 'challenge'),
			body['assertion'],
		);
		return c.body(null, 204);
	};
}
