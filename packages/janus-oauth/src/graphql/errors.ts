/** `OAuthError` as the `GraphQLError` the client reads, in the codes `@softistx/janus-graphql` answers with. */

import { denial } from '@softistx/janus-graphql';
import { GraphQLError } from 'graphql';
import { OAuthError } from '../server/errors';

/** A `BAD_USER_INPUT` 400 with `message`, for an argument the client got wrong. */
export function badInput(message: string): GraphQLError {
	return new GraphQLError(message, {
		extensions: { code: 'BAD_USER_INPUT', http: { status: 400 } },
	});
}

/**
 * No `originalError`: Yoga's default masking hides any error whose
 * `originalError` is not a `GraphQLError`, and would answer
 * `INTERNAL_SERVER_ERROR`.
 *
 * A request that is unknown, decided or lapsed is `NOT_FOUND` 404, as a
 * request that is not the viewer's; an `invalid_scope` is `BAD_USER_INPUT` 400.
 * Anything else is left as it is.
 */
export function graphqlErrorOf(error: unknown): unknown {
	if (!(error instanceof OAuthError)) return error;
	if (error.code === 'invalid_scope') {
		return badInput(error.message);
	}
	return denial('NOT_FOUND', 'The authorization request was not found');
}

/** Runs `work`, turning an `OAuthError` into its `GraphQLError`. */
export async function translated<T>(work: () => Promise<T>): Promise<T> {
	try {
		return await work();
	} catch (error) {
		throw graphqlErrorOf(error);
	}
}
