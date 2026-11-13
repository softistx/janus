/**
 * `ctx.janus`, built once per request by `useJanus()`: a lazy
 * authentication, and the per-request check `can()` and the directives ask
 * through.
 */

export { type ContextOptions, createJanusContext } from './create';
export {
	answerOf,
	type Check,
	checkOf,
	clockOf,
	cookieOfContext,
	janusOf,
} from './registry';
export { resolveAuth } from './resolve';
