/**
 * Every refusal as a `GraphQLError` whose `extensions` carry a `code` and the
 * HTTP status Yoga answers with: `{ code, http: { status } }`. This package
 * defines no error class of its own — every denial goes through `denial()`
 * and is a `GraphQLError`, and what `@softistx/janus` throws stays its own until
 * `janusMaskError()` reads it. The one other error built here is
 * `avatarResolvers`' refusal of a bad `size` (`BAD_USER_INPUT`, in `avatar.ts`).
 */

import { JanusError, type JanusErrorStatus, statusOf } from '@softistx/janus';
import { GraphQLError } from 'graphql';
import { type MappedCode, remapped } from './map-code';
import { maskedError } from './mask-error';
import { janusErrorIn, reporting } from './report';

/** What a guard answers without asking `@softistx/janus`: no user, or not this one. */
export type DenialCode = 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND';

/** A denial: `UNAUTHENTICATED` 401, `FORBIDDEN` 403 or `NOT_FOUND` 404. */
export function denial(code: DenialCode, message?: string): GraphQLError {
	const [status, fallback] = denialOf(code);
	return new GraphQLError(message ?? fallback, {
		extensions: { code, http: { status } },
	});
}

function denialOf(code: DenialCode): readonly [number, string] {
	switch (code) {
		case 'UNAUTHENTICATED':
			return [401, 'Not signed in'];
		case 'FORBIDDEN':
			return [403, 'Forbidden'];
		case 'NOT_FOUND':
			return [404, 'Not found'];
	}
}

/**
 * A `JanusError` as the client may read it: its code and status, and only
 * what the client can act on — `issues`, `minLength`, `attemptsLeft`,
 * `retryAfter`, `maxActive`, `field`, and a social flow's `returnTo` and `flowSpent`. Never `reason`, `login`, `slot` or a cause: those are for
 * your logs. A throttled sign-in, and a request past its e-mails
 * (`MAIL_THROTTLED`, 429), also carry their `Retry-After` header in
 * `http.headers`, which Yoga answers with.
 *
 * `STORE_FAILED` is `SERVICE_UNAVAILABLE` 503 — **an outage is never a
 * denial** — and no message of the core's reaches the client.
 */
export function janusGraphQLError(error: JanusError): GraphQLError {
	const status = statusOf(error.code);
	const code = codeOf(error);
	return new GraphQLError(messageOf(status), {
		originalError: error,
		extensions: {
			code,
			http: httpOf(error, status),
			...actionable(error),
			...flowOf(error),
		},
	});
}

/** The client's code: `STORE_FAILED` is an outage, a cursor replayed against another list is the client's bad input. */
function codeOf(error: JanusError): string {
	switch (error.code) {
		case 'STORE_FAILED':
			return 'SERVICE_UNAVAILABLE';
		case 'CURSOR_FILTER_MISMATCH':
			return 'BAD_USER_INPUT';
		default:
			return error.code;
	}
}

/**
 * A fixed message per status: the core's own message names a hash prefix or
 * a version, which are for your logs. The client reads `extensions.code`.
 */
function messageOf(status: JanusErrorStatus): string {
	switch (status) {
		case 400:
			return 'Invalid request';
		case 401:
			return 'Invalid credentials';
		case 403:
			return 'Forbidden';
		case 404:
			return 'Not found';
		case 409:
			return 'Conflict';
		case 429:
			return 'Too many requests, retry later';
		case 502:
			return 'Bad gateway';
		case 503:
			return 'The service is unavailable, retry later';
		case 500:
		case 501:
			return 'Internal server error';
	}
}

/** The status, and the `Retry-After` of a throttled sign-in or request. */
function httpOf(
	error: JanusError,
	status: JanusErrorStatus,
): Record<string, unknown> {
	return error.retryAfter === undefined
		? { status }
		: { status, headers: { 'Retry-After': String(error.retryAfter) } };
}

/** The fields of a refusal a client can act on, as `@softistx/janus-hono`'s `bodyOf`. */
function actionable(error: JanusError): Record<string, unknown> {
	switch (error.code) {
		case 'USER_INVALID':
			return { issues: error.issues ?? [] };
		case 'PASSWORD_TOO_SHORT':
			return error.minLength === undefined
				? {}
				: { minLength: error.minLength };
		case 'CODE_INVALID':
			return {
				...(error.attemptsLeft === undefined
					? {}
					: { attemptsLeft: error.attemptsLeft }),
				...(error.retryAfter === undefined
					? {}
					: { retryAfter: error.retryAfter }),
			};
		case 'CREDENTIALS_INVALID':
		case 'MAIL_THROTTLED':
			return error.retryAfter === undefined
				? {}
				: { retryAfter: error.retryAfter };
		case 'API_KEY_LIMIT':
		case 'INVITATION_LIMIT':
		case 'PASSKEY_LIMIT':
			return error.maxActive === undefined
				? {}
				: { maxActive: error.maxActive };
		case 'API_KEY_INVALID':
		case 'INVITATION_INVALID':
		case 'PASSKEY_INVALID':
			return error.field === undefined ? {} : { field: error.field };
		case 'INVALID_CURSOR':
		case 'CURSOR_FILTER_MISMATCH':
			return { field: error.field ?? 'after' };
		default:
			return {};
	}
}

/**
 * What a social refusal tells the BFF: `returnTo`, the path the flow was
 * started with — only when the error carries it, which is after the flow was
 * authenticated — and `flowSpent`: `false` means keep the flow cookie.
 * Neither is for logs; the account id, the e-mail and the cause never get here.
 */
function flowOf(error: JanusError): Record<string, unknown> {
	return {
		...(error.returnTo === undefined ? {} : { returnTo: error.returnTo }),
		...(error.flowSpent === undefined ? {} : { flowSpent: error.flowSpent }),
	};
}

/**
 * A rejection handler: a `JanusError` becomes its `GraphQLError`, anything
 * else goes on as it is. `.then(undefined, rethrown)`.
 */
export function rethrown(error: unknown): never {
	throw error instanceof JanusError ? janusGraphQLError(error) : error;
}

/**
 * Yoga's `maskError` signature (and envelop 5's, which has no `context`): what
 * a `fallback` is.
 */
export type MaskError = (
	error: unknown,
	message: string,
	isDev?: boolean,
	// biome-ignore lint/suspicious/noExplicitAny: Yoga types its context parameter; `unknown` would refuse Yoga's own `maskError`.
	context?: any,
) => Error;

/**
 * What `janusMaskError()` answers: it fits Yoga's `maskError`, envelop 5's
 * (`isDev` third) and envelop 6's (`context` third) alike, so the third
 * argument is told apart by its type.
 */
export type JanusMaskError = (
	error: unknown,
	message: string,
	isDevOrContext?: unknown,
	context?: unknown,
) => Error;

/** What `janusMaskError()` takes. */
export interface JanusMaskErrorOptions {
	/**
	 * Called once with every `JanusError` answered 5xx — `STORE_FAILED`,
	 * `UNSUPPORTED`, `PERMISSION_DEPTH` — whichever path it took: a
	 * directive, `requireUser()`, `can()`, or a resolver that let it through.
	 * Its `slot`, `operation`, `reason` and cause are for your logs; the
	 * response never carries them.
	 *
	 * **It cannot change the answer**: one that throws, or rejects, is a
	 * `process.emitWarning`, and the 503 is sent all the same.
	 */
	readonly report?: (error: JanusError) => unknown;
	/**
	 * Every error that is not a `JanusError`; default: Yoga's `maskError` behaviour, see `janusMaskError()`.
	 * It has Yoga's signature: `isDev` third, `context` fourth, also under envelop 6, which sends the context third.
	 */
	readonly fallback?: MaskError;
	/**
	 * Answers a code of yours in place of one of the package's. Called with
	 * the `extensions.code` of every `GraphQLError` the mask is about to
	 * return — a directive's `UNAUTHENTICATED`, `FORBIDDEN`,
	 * `STEP_UP_REQUIRED`, a resolver's `NOT_FOUND`, `SERVICE_UNAVAILABLE`… —
	 * and that error. Return `undefined` to keep the answer as it is.
	 * Otherwise the error is rebuilt with `code` (and `message`, and
	 * `extensions.http.status`, when given), keeping its other extensions,
	 * nodes, source, positions, path and `originalError`.
	 */
	readonly mapCode?: (
		code: string,
		error: GraphQLError,
	) => MappedCode | undefined;
}

/**
 * Yoga's `maskedErrors.maskError`: a `JanusError` a resolver let through is
 * answered with its code and status — `STORE_FAILED` as 503, never masked
 * into a 500 and never a denial — and every other error goes to `fallback`.
 *
 * Without a `fallback`, every other error is masked as Yoga's own `maskError`
 * does: a `GraphQLError` of your own is kept, anything else becomes `message`
 * with `INTERNAL_SERVER_ERROR` and `unexpected: true` (so a failure with no
 * `data`, such as a context factory that throws, is still HTTP 500), keeping
 * `extensions.http`, and showing the original error only in development
 * (`isDev`). Passing Yoga's `maskError` as `fallback` is no longer needed.
 *
 * ```ts
 * import { createYoga } from 'graphql-yoga';
 * createYoga({
 *   schema,
 *   plugins,
 *   maskedErrors: {
 *     maskError: janusMaskError({ report: (error) => logger.error(error) }),
 *   },
 * });
 * ```
 */
export function janusMaskError(
	options: JanusMaskErrorOptions | MaskError = {},
): JanusMaskError {
	const {
		report,
		fallback = maskedError,
		mapCode,
	} = typeof options === 'function' ? { fallback: options } : options;
	const reported = report === undefined ? undefined : reporting(report);
	const mask = masking(fallback, reported);
	return mapCode === undefined
		? mask
		: (error, message, isDevOrContext, context) => {
				const masked = mask(error, message, isDevOrContext, context);
				return masked instanceof GraphQLError
					? remapped(masked, mapCode)
					: masked;
			};
}

function masking(
	fallback: MaskError,
	reported: ((error: unknown) => void) | undefined,
): JanusMaskError {
	return (error, message, isDevOrContext, context) => {
		reported?.(error);
		const original = janusErrorIn(error);
		if (original !== null) {
			const answer = janusGraphQLError(original);
			return error instanceof GraphQLError
				? new GraphQLError(answer.message, {
						nodes: error.nodes ?? null,
						path: error.path ?? null,
						originalError: original,
						extensions: answer.extensions,
					})
				: answer;
		}
		// envelop 6 passes the context third, Yoga and envelop 5 `isDev`.
		return typeof isDevOrContext === 'boolean' || isDevOrContext === undefined
			? fallback(error, message, isDevOrContext, context)
			: fallback(error, message, undefined, context ?? isDevOrContext);
	};
}
