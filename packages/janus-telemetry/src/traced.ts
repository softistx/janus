import { JanusError, type JanusErrorCode } from '@softistx/janus';
import { type SpanScope, span } from '@softistx/telemetry';

/**
 * What each code is. A **failure** is the server's to fix, and fails its span;
 * a **refusal** — a wrong password, a taken login, a spent token — is an
 * answer, and leaves it `ok`. Exhaustive, so a new code does not compile until
 * it is classified.
 */
function kindOf(code: JanusErrorCode): 'failure' | 'refusal' {
	switch (code) {
		case 'STORE_FAILED':
		case 'UNSUPPORTED':
		case 'PERMISSION_DEPTH':
		case 'HASH_UNSUPPORTED':
		case 'PROVIDER_ERROR':
			return 'failure';
		case 'NOT_FOUND':
		case 'LOGIN_TAKEN':
		case 'EMAIL_CHANGE_NEEDS_PROOF':
		case 'PHONE_CHANGE_NEEDS_PROOF':
		case 'VERSION_CONFLICT':
		case 'INVITATION_PENDING':
		case 'USER_INVALID':
		case 'AVATAR_ID_INVALID':
		case 'PASSWORD_TOO_SHORT':
		case 'CREDENTIALS_INVALID':
		case 'USER_INACTIVE':
		case 'EMAIL_UNVERIFIED':
		case 'STEP_UP_REQUIRED':
		case 'TOKEN_UNKNOWN':
		case 'TOKEN_SPENT':
		case 'TOKEN_EXPIRED':
		case 'TOKEN_STALE':
		case 'CODE_INVALID':
		case 'MAIL_THROTTLED':
		case 'MAGIC_LINK_DISABLED':
		case 'SECOND_FACTOR_NOT_ENROLLED':
		case 'SECOND_FACTOR_ACTIVE':
		case 'INVALID_CURSOR':
		case 'CURSOR_FILTER_MISMATCH':
		case 'API_KEY_LIMIT':
		case 'API_KEY_NOT_STANDING':
		case 'API_KEY_INVALID':
		case 'API_KEY_REFUSED':
		case 'INVITATION_LIMIT':
		case 'INVITATION_NOT_PENDING':
		case 'INVITATION_REFUSED':
		case 'INVITATION_INVALID':
		case 'PASSWORD_REQUIRED':
		case 'FLOW_EXPIRED':
		case 'FLOW_MISMATCH':
		case 'FLOW_PURPOSE_MISMATCH':
		case 'RETURN_TO_INVALID':
		case 'SOCIAL_PROVIDER_UNKNOWN':
		case 'SIGN_UP_DISABLED':
		case 'SOCIAL_STEP_UP_UNMET':
		case 'EMAIL_NOT_VERIFIED_FOR_LINK':
		case 'SOCIAL_ACCOUNT_TAKEN':
		case 'LAST_SIGN_IN_METHOD':
		case 'PASSKEY_INVALID':
		case 'PASSKEY_TAKEN':
		case 'PASSKEY_LIMIT':
			return 'refusal';
	}
}

/** A `JanusError` the caller caused; anything else, or a failure code, is not. */
export function isRefusal(error: unknown): error is JanusError {
	return error instanceof JanusError && kindOf(error.code) === 'refusal';
}

/** What a span or an event carries: scalars only, and never an absent one. */
export type Fields = Readonly<Record<string, string | number | boolean>>;

/** `fields` without its `undefined` values. */
export function fieldsOf(
	fields: Readonly<Record<string, string | number | boolean | undefined>>,
): Fields {
	const kept: Record<string, string | number | boolean> = {};
	for (const [key, value] of Object.entries(fields)) {
		if (value !== undefined) kept[key] = value;
	}
	return kept;
}

/** The `id` of a user reference, a subject or an object — or nothing. */
export function idOf(value: unknown): string | undefined {
	if (typeof value === 'string') return value;
	if (typeof value === 'object' && value !== null && 'id' in value) {
		const id: unknown = value.id;
		if (typeof id === 'string') return id;
	}
	return undefined;
}

/** The `type` of a subject or an object — or nothing. */
export function typeOf(value: unknown): string | undefined {
	if (typeof value === 'object' && value !== null && 'type' in value) {
		const type: unknown = value.type;
		if (typeof type === 'string') return type;
	}
	return undefined;
}

/** How a traced call ended, for what is written after it. */
export type Outcome =
	| { readonly ok: true; readonly value: unknown }
	| { readonly ok: false; readonly refusal: JanusError };

/**
 * Runs `call` in a span. **A refusal is an answer**: the span ends `ok`, with
 * `janus.refusal` set to its code, and the error is rethrown once the span is
 * over. A failure is rethrown inside it, so the span is `error`, with the
 * store slot and operation a `StoreFailure` names.
 *
 * `after` sees the outcome inside the span, outside the flow's `try`, and a
 * throw from it is dropped: telemetry never changes what a flow answers.
 */
export async function traced<T>(
	name: string,
	fields: Fields,
	call: () => Promise<T>,
	after: (scope: SpanScope, outcome: Outcome) => void,
): Promise<T> {
	const ended = await span(name, { attributes: fields }, async (scope) => {
		let outcome: { ok: true; value: T } | { ok: false; refusal: JanusError };
		try {
			outcome = { ok: true, value: await call() };
		} catch (error) {
			if (error instanceof JanusError) {
				scope.attribute('janus.error.code', error.code);
				if (error.slot !== undefined)
					scope.attribute('janus.store.slot', error.slot);
				if (error.operation !== undefined) {
					scope.attribute('janus.store.operation', error.operation);
				}
			}
			if (!isRefusal(error)) throw error;
			scope.attribute('janus.refusal', error.code);
			outcome = { ok: false, refusal: error };
		}
		try {
			after(scope, outcome);
		} catch {
			// A signal is never worth a flow's answer.
		}
		return outcome;
	});
	if (!ended.ok) throw ended.refusal;
	return ended.value;
}
