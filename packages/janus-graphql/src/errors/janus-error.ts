import { JanusError, type JanusErrorStatus, statusOf } from '@softistx/janus';
import { GraphQLError } from 'graphql';

/**
 * A `JanusError` as the client may read it: its code and status, and only
 * what the client can act on — `issues`, `minLength`, `attemptsLeft`,
 * `retryAfter`, `maxActive`, `field`, an invitation code's refusal `reason` (`unknown`, `expired`, `accepted`, `revoked`), and a social flow's `returnTo` and `flowSpent`. Never any other `reason`, `login`, `slot` or a cause: those are for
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
		case 'API_KEY_NOT_STANDING':
			return {};
		case 'API_KEY_LIMIT':
		case 'INVITATION_LIMIT':
		case 'PASSKEY_LIMIT':
			return error.maxActive === undefined
				? {}
				: { maxActive: error.maxActive };
		case 'INVITATION_INVALID':
			return {
				...(error.field === undefined ? {} : { field: error.field }),
				...(isInvitationRefusal(error.reason) ? { reason: error.reason } : {}),
			};
		case 'API_KEY_INVALID':
		case 'PASSKEY_INVALID':
			return error.field === undefined ? {} : { field: error.field };
		case 'INVALID_CURSOR':
		case 'CURSOR_FILTER_MISMATCH':
			return { field: error.field ?? 'after' };
		default:
			return {};
	}
}

const INVITATION_REFUSALS: readonly unknown[] = [
	'unknown',
	'expired',
	'accepted',
	'revoked',
];

/** Only `INVITATION_INVALID`'s own reasons reach the client; any other `reason` stays in the logs. */
function isInvitationRefusal(
	reason: unknown,
): reason is 'unknown' | 'expired' | 'accepted' | 'revoked' {
	return INVITATION_REFUSALS.includes(reason);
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
