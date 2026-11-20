/** `janusMaskError({ mapCode })`: an application's own code on the answer. */

import { GraphQLError } from 'graphql';

/** What `mapCode` answers: the code of your own, and optionally its message and HTTP status. */
export interface MappedCode {
	readonly code: string;
	readonly message?: string;
	readonly status?: number;
}

/** `mapCode`: your own code for the `extensions.code` of an error, or `undefined` to keep it. */
export type MapCode = (
	code: string,
	error: GraphQLError,
) => MappedCode | undefined;

export function remapped(error: GraphQLError, mapCode: MapCode): GraphQLError {
	const code = error.extensions?.['code'];
	const mapped = typeof code === 'string' ? mapCode(code, error) : undefined;
	if (mapped === undefined) return error;
	const extensions: Record<string, unknown> = {
		...error.extensions,
		code: mapped.code,
	};
	if (mapped.status !== undefined) {
		extensions['http'] = {
			...(error.extensions?.['http'] as object | undefined),
			status: mapped.status,
		};
	}
	return new GraphQLError(mapped.message ?? error.message, {
		nodes: error.nodes,
		source: error.source,
		positions: error.positions,
		path: error.path,
		originalError: error.originalError ?? undefined,
		extensions,
	});
}
