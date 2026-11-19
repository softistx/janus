import type {
	Clock,
	Principal,
	RequestLike,
	ServiceKeyAuthenticated,
} from '@softistx/janus';
import { memoized } from '../memo';
import {
	type AnyUser,
	answers,
	type Built,
	type Check,
	checks,
	clocks,
} from './registry';
import { type AuthOrResolver, instanceOf } from './resolve';

/** What `createJanusContext` reads from `useJanus()`'s options. */
export interface ContextOptions {
	readonly auth: AuthOrResolver;
	/** What an `auth` function is called with: the context the request's `ctx` is built from. */
	readonly context?: unknown;
	/** What the resolver's error names: a `request` (HTTP) or a `connection` (graphql-ws). */
	readonly what?: 'request' | 'connection';
	readonly access?: { readonly can: unknown } | undefined;
	readonly type?: string | undefined;
	readonly clock?: Clock | undefined;
	/** Accept an API key beside a session: `authenticate(request, { apiKey: true })`. */
	readonly apiKey?: boolean | 'service' | undefined;
	/** The call the consumer wrote, named by the no-request `TypeError`. */
	readonly caller?: string;
}

/**
 * `ctx.janus` for one request. `authenticate` runs the first time `user()`
 * or `session()` is asked, once, and its answer — or its failure — is the
 * answer of both from then on.
 *
 * A context with no request — a transport that is not HTTP, or a graphql-ws
 * connection no `janusConnection().onConnect` accepted — answers a
 * `TypeError` from `user()`, not `null`: anonymous is an answer, and nothing
 * here asked.
 */
export function createJanusContext(
	request: RequestLike | undefined,
	options: ContextOptions,
): Built {
	const {
		auth,
		access,
		type,
		clock,
		apiKey,
		caller = 'useJanus()',
		context,
		what = 'request',
	} = options;
	let answer: Promise<Principal<AnyUser> | ServiceKeyAuthenticated | null>;
	let asked = false;
	const authenticated = () => {
		if (!asked) {
			asked = true;
			answer =
				request === undefined
					? Promise.reject(
							new TypeError(
								`${caller}: the GraphQL context has no request to authenticate — build the context from an HTTP request, or accept a graphql-ws connection with janusConnection().onConnect`,
							),
						)
					: instanceOf(auth, context, caller, janus, what).then((instance) =>
							instance.authenticate(request, {
								...(type === undefined ? {} : { type }),
								...(apiKey === true || apiKey === 'service'
									? { apiKey: true }
									: {}),
								...(apiKey === 'service' ? { service: true } : {}),
							}),
						);
		}
		return answer;
	};

	const janus: object = Object.freeze({
		user: () => authenticated().then((current) => current?.user ?? null),
		session: () => authenticated().then((current) => current?.session ?? null),
		// Only when `apiKey: true`: a context without it keeps its three keys.
		...(apiKey === true || apiKey === 'service'
			? {
					principal: () => authenticated(),
					apiKey: () =>
						authenticated().then((current) =>
							current?.via === 'apiKey' || current?.via === 'serviceKey'
								? current.apiKey
								: null,
						),
				}
			: {}),
		...(access === undefined ? {} : { access }),
	});
	if (access !== undefined) {
		const can = access.can as Check;
		checks.set(janus, {
			memo: memoized(access),
			fresh: (...args) => can.apply(access, args),
		});
	}
	if (clock !== undefined) clocks.set(janus, clock);
	answers.set(janus, () => (asked ? answer : undefined));
	return janus as unknown as Built;
}
