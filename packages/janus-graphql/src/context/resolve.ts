import type {
	Principal,
	RequestLike,
	ServiceKeyAuthenticated,
} from '@softistx/janus';
import type { SessionCookie } from '../renewal';
import { type AnyUser, cookies } from './registry';

type LooseAuth = {
	authenticate(
		request: RequestLike,
		options?: {
			readonly type?: string;
			readonly apiKey?: boolean;
			readonly service?: boolean;
		},
	): Promise<Principal<AnyUser> | ServiceKeyAuthenticated | null>;
};

/** `auth` as the options give it: an instance, or a function answering one. */
export type AuthOrResolver =
	| LooseAuth
	| ((
			ctx: never,
	  ) => LooseAuth | null | undefined | Promise<LooseAuth | null | undefined>);

/**
 * The instance that serves a request: `auth` itself, or what the function
 * given as `auth` answers for `context`. A function that answers none, or
 * something that is not what `janus()` answered, is a `TypeError`; one that
 * throws or rejects is its own error, unchanged.
 */
export async function resolveAuth(
	auth: AuthOrResolver,
	context: unknown,
	caller: string,
	what: 'request' | 'connection' = 'request',
): Promise<LooseAuth> {
	if (typeof auth !== 'function') return auth;
	const instance = await (auth as (ctx: unknown) => unknown)(context);
	if (instance === null || instance === undefined) {
		throw new TypeError(
			`${caller}: the auth resolver answered no janus() instance for this ${what} — return what janus() answered, or ${
				what === 'request'
					? 'throw to refuse the request'
					: 'throw to refuse it'
			}`,
		);
	}
	if (
		typeof (instance as { readonly authenticate?: unknown }).authenticate !==
		'function'
	) {
		throw new TypeError(
			`${caller}: the auth resolver answered something that is not what janus() answered`,
		);
	}
	return instance as LooseAuth;
}

export async function instanceOf(
	auth: AuthOrResolver,
	context: unknown,
	caller: string,
	janus: object,
	what: 'request' | 'connection',
): Promise<LooseAuth> {
	const instance = await resolveAuth(auth, context, caller, what);
	cookies.set(janus, (instance as { readonly cookie?: SessionCookie }).cookie);
	return instance;
}
