/**
 * Every refusal as a `GraphQLError` whose `extensions` carry a `code` and the
 * HTTP status Yoga answers with: `{ code, http: { status } }`. This package
 * defines no error class of its own — every denial goes through `denial()`
 * and is a `GraphQLError`, and what `@softistx/janus` throws stays its own until
 * `janusMaskError()` reads it. The one other error built here is
 * `avatarResolvers`' refusal of a bad `size` (`BAD_USER_INPUT`, in `avatar.ts`).
 */

export { type DenialCode, denial } from './denial';
export { janusGraphQLError, rethrown } from './janus-error';
export {
	type JanusMaskError,
	type JanusMaskErrorOptions,
	janusMaskError,
	type MaskError,
} from './mask';
