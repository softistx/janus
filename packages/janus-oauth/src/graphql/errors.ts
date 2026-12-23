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

/** Every miss on a request answers this, whatever the cause: nothing tells the cases apart. */
export const requestNotFound = () =>
	denial('NOT_FOUND', 'The authorization request was not found');

/**
 * No `originalError`: Yoga's default masking hides any error whose
 * `originalError` is not a `GraphQLError`, and would answer
 * `INTERNAL_SERVER_ERROR`.
 *
 * An `invalid_scope`, an `invalid_authorization_details` (a detail the
 * request did not ask for) and an `unmet_authentication_requirements` (an
 * unknown `authTime` on a request that sent `max_age`) are `BAD_USER_INPUT`
 * 400. Every other `OAuthError` is
 * `NOT_FOUND` 404 (`requestNotFound`): a request that is unknown, decided or
 * lapsed answers as one that is not the viewer's. An error that is not an
 * `OAuthError` is returned as it is.
 */
export function graphqlErrorOf(error: unknown): unknown {
	if (!(error instanceof OAuthError)) return error;
	if (
		error.code === 'invalid_scope' ||
		error.code === 'invalid_authorization_details' ||
		error.code === 'unmet_authentication_requirements'
	) {
		return badInput(error.message);
	}
	return requestNotFound();
}

/** Runs `work`, turning an `OAuthError` into its `GraphQLError`. */
export async function translated<T>(work: () => Promise<T>): Promise<T> {
	try {
		return await work();
	} catch (error) {
		throw graphqlErrorOf(error);
	}
}
