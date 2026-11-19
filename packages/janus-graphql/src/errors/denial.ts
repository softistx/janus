import { GraphQLError } from 'graphql';

/** What a guard answers without asking `@softistx/janus`: no user, or not this one. */
export type DenialCode = 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND';

/** A denial: `UNAUTHENTICATED` 401, `FORBIDDEN` 403 or `NOT_FOUND` 404. */
export function denial(
	code: DenialCode,
	message?: string,
	extensions: Readonly<Record<string, unknown>> = {},
): GraphQLError {
	const [status, fallback] = denialOf(code);
	return new GraphQLError(message ?? fallback, {
		extensions: { ...extensions, code, http: { status } },
	});
}

function denialOf(code: DenialCode): readonly [number, string] {
	switch (code) {
		case 'UNAUTHENTICATED':
			return [401, 'Not signed in'];
		case 'FORBIDDEN':
			return [403, 'Forbidden'];
		case 'NOT_FOUND':
			return [404, 'Not found'];
	}
}
