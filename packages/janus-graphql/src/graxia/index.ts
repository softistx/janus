/**
 * `@softistx/janus-graphql/graxia` — `@softistx/janus` in a `@graxia/core`
 * server, beside the Yoga/envelop plugin of the main entry point.
 *
 * - `janusGraxia({ auth, access?, type?, clock?, apiKey?, loaders?, conditions? })`
 *   — the graxia plugin: `ctx.janus` on every request and the renewed session
 *   cookie on the response;
 * - `guardGraxiaSchema(schema, options)` — applies `@authenticated`, `@fresh`
 *   and `@permission` to the schema given to `createGraxia()`;
 * - `janusGraxiaMaskError({ report?, fallback?, mapCode? })` — the `maskError`
 *   option of `createGraxia()`, `janusMaskError()`'s behaviour.
 */

export type {
	GraxiaMaskError,
	GraxiaMaskInfo,
	JanusGraxiaMaskErrorOptions,
} from './mask';
export { janusGraxiaMaskError } from './mask';
export { guardGraxiaSchema, janusGraxia } from './plugin';
