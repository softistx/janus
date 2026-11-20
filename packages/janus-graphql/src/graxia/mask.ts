import { GraphQLError } from 'graphql';
import { type JanusMaskErrorOptions, janusMaskError } from '../errors/mask';

/** What graxia gives a `maskError` beside the error: `MaskInfo` of `@softistx/graxia`. */
export interface GraxiaMaskInfo {
	readonly correlationId: string | undefined;
}

/** graxia's `MaskError`: what `createGraxia({ maskError })` takes. */
export type GraxiaMaskError = (
	error: GraphQLError,
	info: GraxiaMaskInfo,
) => GraphQLError;

/** What `janusGraxiaMaskError()` takes: `janusMaskError()`'s, with a `fallback` of graxia's shape. */
export interface JanusGraxiaMaskErrorOptions
	extends Pick<JanusMaskErrorOptions, 'report' | 'mapCode'> {
	/**
	 * Every error that is not a `JanusError`; default: graxia's own masker
	 * (`Unexpected error.`, `INTERNAL_SERVER_ERROR`, the correlation id and a
	 * `fix`, keeping the path and positions).
	 */
	readonly fallback?: GraxiaMaskError;
}

const MESSAGE = 'Unexpected error.';

/** graxia's default masker, which `@softistx/graxia` does not export as a value. */
function defaultFallback(
	error: GraphQLError,
	{ correlationId }: GraxiaMaskInfo,
): GraphQLError {
	return new GraphQLError(MESSAGE, {
		nodes: error.nodes ?? null,
		source: error.source ?? null,
		positions: error.positions ?? null,
		path: error.path ?? null,
		extensions: {
			code: 'INTERNAL_SERVER_ERROR',
			...(correlationId === undefined ? {} : { correlationId }),
			fix: 'Retry later; quote the correlationId when you report it.',
		},
	});
}

/**
 * `janusMaskError()` for graxia: the `maskError` of `createGraxia()`. A
 * `JanusError` a resolver let through is answered with its code and status
 * (`STORE_FAILED` as 503, never masked into a 500 and never a denial), every
 * 5xx goes to `report`, `mapCode` answers your own codes — exactly as the
 * Yoga masker does — and every other error goes to `fallback`.
 *
 * ```ts
 * createGraxia({ schema, plugins: [janusGraxia({ auth })], maskError: janusGraxiaMaskError() });
 * ```
 *
 * graxia calls it only for an error it masks (a plain `Error`, a library
 * error); a `GraphQLError` of your own, and a denial, reach the client as is.
 */
export function janusGraxiaMaskError(
	options: JanusGraxiaMaskErrorOptions = {},
): GraxiaMaskError {
	const { fallback = defaultFallback, report, mapCode } = options;
	const mask = janusMaskError({
		...(report === undefined ? {} : { report }),
		...(mapCode === undefined ? {} : { mapCode }),
		// The info rides in the context slot, so the fallback needs no closure per call.
		fallback: (error, _message, _isDev, info: GraxiaMaskInfo) =>
			fallback(error as GraphQLError, info),
	});
	return (error, info) => {
		const masked = mask(error, MESSAGE, false, info);
		return masked instanceof GraphQLError
			? masked
			: new GraphQLError(masked.message, { originalError: masked });
	};
}
