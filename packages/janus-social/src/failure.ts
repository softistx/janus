/**
 * Turns what oauth4webapi and `fetch` throw into the one error this package
 * throws: `SocialError('PROVIDER_ERROR')`, with a `reason` for the logs. The
 * original stays as `cause`; **a message never carries a URL, a token or what
 * the provider wrote**, since the core's callers may log it.
 */

import { SocialError } from '@softistx/janus';
import {
	AuthorizationResponseError,
	OperationProcessingError,
	ResponseBodyError,
	UnsupportedOperationError,
	WWWAuthenticateChallengeError,
} from 'oauth4webapi';
import { GuardError } from './guard-error';

type Reason = 'denied' | 'refused' | 'unreachable';

/** A `PROVIDER_ERROR` that says only the step and the reason. */
export function providerError(
	step: string,
	reason: Reason,
	cause?: unknown,
): SocialError {
	const said =
		reason === 'denied'
			? 'the visitor refused the authorization'
			: reason === 'unreachable'
				? 'the identity provider could not be reached'
				: 'the identity provider refused or answered something unusable';
	return new SocialError('PROVIDER_ERROR', `${step}: ${said}`, {
		reason,
		...(cause === undefined ? {} : { cause }),
	});
}

/** Runs one step of the exchange; whatever it throws leaves as `PROVIDER_ERROR`. */
export async function inStep<T>(
	step: string,
	run: () => Promise<T> | T,
): Promise<T> {
	try {
		return await run();
	} catch (failure) {
		throw classify(step, failure);
	}
}

/**
 * What may be kept of an oauth4webapi error. **Never the error itself**: in
 * oauth4webapi 3 its `cause`, `response` and `body` hold the whole token
 * response (access, refresh and ID tokens), the ID token's claims or the
 * callback's parameters, authorization code included. Only the class name,
 * oauth4webapi's own `code` and the OAuth `error` string are kept.
 */
function scrubbed(failure: Error): Record<string, string> {
	const { code, error } = failure as { code?: unknown; error?: unknown };
	return {
		name: failure.name,
		...(typeof code === 'string' ? { code } : {}),
		...(typeof error === 'string' && /^[\x20-\x7e]{1,64}$/.test(error)
			? { error }
			: {}),
	};
}

function classify(step: string, failure: unknown): SocialError {
	if (failure instanceof SocialError) return failure;
	if (failure instanceof GuardError) {
		return providerError(
			step,
			failure.code === 'dns' || failure.code === 'server-error'
				? 'unreachable'
				: 'refused',
			scrubbed(failure),
		);
	}
	if (failure instanceof AuthorizationResponseError) {
		return providerError(
			step,
			failure.error === 'access_denied' ? 'denied' : 'refused',
			scrubbed(failure),
		);
	}
	if (
		failure instanceof ResponseBodyError ||
		failure instanceof WWWAuthenticateChallengeError ||
		failure instanceof UnsupportedOperationError ||
		failure instanceof OperationProcessingError
	) {
		return providerError(step, 'refused', scrubbed(failure));
	}
	return providerError(
		step,
		reached(failure) ? 'refused' : 'unreachable',
		failure instanceof Error ? scrubbed(failure) : undefined,
	);
}

/** Whether a failure is a refusal of an answer, rather than no answer: a network error or a timeout is the latter. */
function reached(failure: unknown): boolean {
	if (failure instanceof TypeError) return false;
	if (failure instanceof DOMException) return false;
	const cause = (failure as { cause?: unknown } | null)?.cause;
	if (cause instanceof TypeError || cause instanceof DOMException) return false;
	return true;
}
