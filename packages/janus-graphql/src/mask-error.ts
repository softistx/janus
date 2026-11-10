/**
 * The default `fallback` of `janusMaskError()`: what graphql-yoga 5's
 * `maskError` does, without importing it (Yoga is not a peer of this package).
 * It keeps `extensions.unexpected: true`, which Yoga reads to answer a failure
 * with no `data` as HTTP 500.
 *
 * One difference, on purpose: Yoga's `coordinate` is left out, since
 * `getSchemaCoordinate` is not in every `@graphql-tools/utils` the peer range
 * allows. It never reaches the response.
 */

import { GraphQLError, type GraphQLErrorOptions } from 'graphql';

/** Yoga's `isOriginalGraphQLError`: a `GraphQLError` whose `originalError` chain holds only `GraphQLError`s. */
function isOriginalGraphQLError(error: unknown): error is GraphQLError {
	if (error instanceof GraphQLError) {
		return (
			error.originalError == null || isOriginalGraphQLError(error.originalError)
		);
	}
	return false;
}

function serialized(error: unknown): unknown {
	if (error instanceof GraphQLError) {
		return error.toJSON();
	}
	if (error instanceof Error) {
		return { message: error.message, stack: error.stack, cause: error.cause };
	}
	return error;
}

/** `process.env.NODE_ENV === 'development'`, read safely outside Node. */
function inDevelopment(): boolean {
	return globalThis.process?.env?.NODE_ENV === 'development';
}

/**
 * Yoga 5's `maskError`: a `GraphQLError` of your own is kept, anything else
 * becomes `message` with `{ code: 'INTERNAL_SERVER_ERROR', unexpected: true }`,
 * the position and path of the original, its `extensions.http`, and — only in
 * development — the serialized `originalError`.
 */
export function maskedError(
	error: unknown,
	message: string,
	isDev: boolean = inDevelopment(),
): Error {
	if (isOriginalGraphQLError(error)) {
		return error;
	}
	const extensions: Record<string, unknown> = {
		code: 'INTERNAL_SERVER_ERROR',
		unexpected: true,
	};
	const options: GraphQLErrorOptions = { extensions };
	if (error instanceof GraphQLError) {
		Object.assign(options, {
			nodes: error.nodes,
			source: error.source,
			positions: error.positions,
			path: error.path,
		});
		if (isDev && error.originalError) {
			extensions['originalError'] = serialized(error.originalError);
		}
		if (error.extensions?.['http']) {
			extensions['http'] = error.extensions['http'];
		}
	} else if (isDev) {
		extensions['originalError'] = serialized(error);
	}
	return new GraphQLError(message, options);
}
