import type { JanusError } from '@softistx/janus';
import { GraphQLError } from 'graphql';
import { type MappedCode, remapped } from '../map-code';
import { maskedError } from '../mask-error';
import { janusErrorIn, reporting } from '../report';
import { janusGraphQLError } from './janus-error';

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
