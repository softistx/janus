/**
 * `@softistx/janus-graphql/graxia` — `@softistx/janus` in a `@softistx/graxia`
 * server, beside the Yoga/envelop plugin of the main entry point.
 *
 * - `janusGraxia({ auth, access?, type?, clock?, apiKey?, loaders?, conditions?, mapCode? })`
 *   — the graxia plugin: `ctx.janus` on every request, the renewed session
 *   cookie on the response, and `mapCode` on the errors of every result;
 * - `guardGraxiaSchema(schema, options)` — applies `@authenticated`, `@fresh`
 *   and `@permission` to the schema given to `createGraxia()`;
 * - `janusGraxiaMaskError({ report?, fallback?, mapCode? })` — the `maskError`
 *   option of `createGraxia()`, `janusMaskError()`'s behaviour.
 */

export type { MapCode, MappedCode } from '../map-code';
export type {
	GraxiaMaskError,
	GraxiaMaskInfo,
	JanusGraxiaMaskErrorOptions,
} from './mask';
export { janusGraxiaMaskError } from './mask';
export type { JanusGraxiaOptions } from './plugin';
export { guardGraxiaSchema, janusGraxia } from './plugin';
