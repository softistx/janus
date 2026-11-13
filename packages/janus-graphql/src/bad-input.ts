/**
 * A bad argument, and the page `limit` every list field checks the same way.
 * Shared by the invitation and API key resolvers.
 */

import { GraphQLError } from 'graphql';

/**
 * `BAD_USER_INPUT` 400 naming the argument in `extensions.field`. Not
 * `denial()`, which speaks of access: this is a bad argument.
 */
export function badInput(message: string, field: string): GraphQLError {
	return new GraphQLError(message, {
		extensions: { code: 'BAD_USER_INPUT', http: { status: 400 }, field },
	});
}

/** The `limit`: absent, or a positive integer (the core bounds it at 100). */
export function limitOf(limit: number | null | undefined) {
	if (limit == null) return {};
	if (!Number.isSafeInteger(limit) || limit < 1) {
		throw badInput('limit must be a positive integer', 'limit');
	}
	return { limit };
}
