import { createLogger, event, span } from '@softistx/telemetry';
import { type Fields, fieldsOf } from './traced';

const log = createLogger('@softistx/janus-oauth');

/** What the authorization server's security signals are written as, inside the endpoint's span. */
const events = {
	clientRefused: event('oauth.client.refused'),
	dpopRefused: event('oauth.dpop.refused'),
	requestDenied: event('oauth.request.denied'),
};

/** The endpoints that get a span, by the `OAuthServer` method that serves them. */
type Endpoint =
	| 'authorize'
	| 'token'
	| 'par'
	| 'introspect'
	| 'revoke'
	| 'device'
	| 'register'
	| 'deny'
	| 'denyDevice';

/** What `InstrumentOAuthOptions.attributes` receives: the endpoint and a client id, never a secret. */
export interface OAuthCall {
	readonly endpoint: Endpoint;
	/** The `client_id` of the request, when it names one. */
	readonly clientId: string | undefined;
}

export interface InstrumentOAuthOptions {
	/**
	 * Attributes added to every span, for what only the application knows (a
	 * tenant id). Called once per call. Keeping a token, a code, an e-mail or
	 * an address out of it is yours; a throw is dropped.
	 */
	readonly attributes?: (call: OAuthCall) => Fields;
}

type Params =
	| URLSearchParams
	| Readonly<Record<string, string | undefined>>
	| undefined;

/** What `createOAuthServer()` answers, as far as it is traced. */
export interface OAuthLike {
	readonly authorize: (...args: never[]) => Promise<unknown>;
	readonly exchange: (...args: never[]) => Promise<unknown>;
	readonly revoke: (...args: never[]) => Promise<unknown>;
	readonly introspect: (...args: never[]) => Promise<unknown>;
	readonly registerClient: (...args: never[]) => Promise<unknown>;
	readonly pushAuthorizationRequest: (...args: never[]) => Promise<unknown>;
	readonly authorizeDevice: (...args: never[]) => Promise<unknown>;
	readonly deny: (...args: never[]) => Promise<unknown>;
	readonly denyDevice: (...args: never[]) => Promise<unknown>;
}

type Method = (...args: unknown[]) => Promise<unknown>;

interface Spec {
	readonly endpoint: Endpoint;
	/** Index of the parameters argument: `client_id`, `grant_type`, `resource` are read from it. */
	readonly params?: number;
	/** Index of the Basic credentials argument. */
	readonly credentials?: number;
	/** Index of the `DPoPRequest` argument. */
	readonly dpop?: number;
	readonly par?: boolean;
}

const SPECS: Readonly<Record<string, Spec>> = {
	authorize: { endpoint: 'authorize', params: 0 },
	exchange: { endpoint: 'token', params: 0, credentials: 1, dpop: 2 },
	pushAuthorizationRequest: {
		endpoint: 'par',
		params: 0,
		credentials: 1,
		dpop: 2,
		par: true,
	},
	introspect: { endpoint: 'introspect', params: 0 },
	revoke: { endpoint: 'revoke', params: 0, credentials: 1 },
	authorizeDevice: { endpoint: 'device', params: 0, credentials: 1 },
	registerClient: { endpoint: 'register' },
	deny: { endpoint: 'deny' },
	denyDevice: { endpoint: 'denyDevice' },
};

function paramOf(params: Params, name: string): string | undefined {
	if (typeof params !== 'object' || params === null) return undefined;
	const value =
		params instanceof URLSearchParams
			? (params.get(name) ?? undefined)
			: params[name];
	return typeof value === 'string' && value !== '' ? value : undefined;
}

/** The code of an `OAuthError`, read by shape so no second copy of the package is needed. */
function oauthCodeOf(error: unknown): string | undefined {
	if (
		error instanceof Error &&
		error.name === 'OAuthError' &&
		'code' in error &&
		typeof error.code === 'string'
	) {
		return error.code;
	}
	return undefined;
}

/** What fails a span: the server could not answer. Any other `OAuthError` is an answer. */
const isFailure = (code: string | undefined): boolean =>
	code === undefined || code === 'temporarily_unavailable';

function paramsOf(args: readonly unknown[], on: Spec): Params {
	return on.params === undefined ? undefined : (args[on.params] as Params);
}

function clientIdOf(args: readonly unknown[], on: Spec): string | undefined {
	const fromParams = paramOf(paramsOf(args, on), 'client_id');
	if (fromParams !== undefined) return fromParams;
	const credentials =
		on.credentials === undefined ? undefined : args[on.credentials];
	if (typeof credentials === 'object' && credentials !== null) {
		const id = (credentials as { clientId?: unknown }).clientId;
		if (typeof id === 'string') return id;
	}
	return undefined;
}

function requestFields(args: readonly unknown[], on: Spec): Fields {
	const params = paramsOf(args, on);
	const proof = on.dpop === undefined ? undefined : args[on.dpop];
	const proofSent =
		typeof proof === 'object' &&
		proof !== null &&
		typeof (proof as { proof?: unknown }).proof === 'string';
	const flagged =
		on.endpoint === 'authorize' || on.endpoint === 'token' || on.par === true;
	return fieldsOf({
		'oauth.endpoint': on.endpoint,
		'oauth.client.id': clientIdOf(args, on),
		'oauth.grant_type': paramOf(params, 'grant_type'),
		'oauth.resource': paramOf(params, 'resource'),
		'oauth.dpop': flagged
			? proofSent || paramOf(params, 'dpop_jkt') !== undefined
			: undefined,
		'oauth.par': flagged
			? on.par === true || paramOf(params, 'request_uri') !== undefined
			: undefined,
	});
}

/** The security events: a refused client, a refused DPoP proof, a denied consent. */
function written(on: Spec, fields: Fields, code: string | undefined): void {
	const client = fields['oauth.client.id'];
	const base = fieldsOf({
		'oauth.endpoint': on.endpoint,
		'oauth.client.id': typeof client === 'string' ? client : undefined,
	});
	if (code === 'invalid_client') {
		log.warn(events.clientRefused({ ...base, 'oauth.error': code }));
	} else if (code === 'invalid_dpop_proof') {
		log.warn(events.dpopRefused({ ...base, 'oauth.error': code }));
	} else if (
		code === undefined &&
		(on.endpoint === 'deny' || on.endpoint === 'denyDevice')
	) {
		log.info(events.requestDenied(base));
	}
}

/** Telemetry never changes what an endpoint answers. */
function signal(write: () => void): void {
	try {
		write();
	} catch {
		// Dropped.
	}
}

function traceCall(
	method: Method,
	on: Spec,
	options: InstrumentOAuthOptions,
): Method {
	return async (...args) => {
		const fields = requestFields(args, on);
		const ended = await span(
			`oauth.${on.endpoint}`,
			{ attributes: fields },
			async (scope) => {
				signal(() => {
					const extra = options.attributes?.({
						endpoint: on.endpoint,
						clientId: clientIdOf(args, on),
					});
					for (const [key, value] of Object.entries(extra ?? {})) {
						scope.attribute(key, value);
					}
				});
				try {
					const value = await method(...args);
					signal(() => written(on, fields, undefined));
					return { ok: true, value } as const;
				} catch (error) {
					const code = oauthCodeOf(error);
					if (code !== undefined) scope.attribute('oauth.error', code);
					signal(() => written(on, fields, code));
					// A refusal is an answer, rethrown once the span is over;
					// anything else fails the span.
					if (isFailure(code)) throw error;
					return { ok: false, error } as const;
				}
			},
		);
		if (!ended.ok) throw ended.error;
		return ended.value;
	};
}

/**
 * The same `createOAuthServer()` object, traced: a span per endpoint —
 * `oauth.authorize`, `oauth.token` (the code, refresh, device and token
 * exchange grants), `oauth.par`, `oauth.introspect`, `oauth.revoke`,
 * `oauth.device` and `oauth.register` — plus `oauth.deny` and
 * `oauth.denyDevice` for a refused consent. Attributes: `oauth.client.id`,
 * `oauth.grant_type`, `oauth.resource`, `oauth.dpop`, `oauth.par`, and, for a
 * refusal, `oauth.error`, the OAuth error code.
 *
 * ```ts
 * const oauth = instrumentOAuth(createOAuthServer(options));
 * const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
 * ```
 *
 * A refusal is an answer: the span is `ok` and the `OAuthError` is rethrown
 * unchanged. Only `temporarily_unavailable` and what is not an `OAuthError`
 * fail it. A refused client authentication is an `oauth.client.refused`
 * warning, a refused DPoP proof an `oauth.dpop.refused` one. Nothing written
 * is a token, a code, a secret, a code verifier, an e-mail or an address.
 */
export function instrumentOAuth<S extends OAuthLike>(
	server: S,
	options: InstrumentOAuthOptions = {},
): S {
	const copy: Record<string, unknown> = Object.fromEntries(
		Object.entries(server),
	);
	for (const [key, on] of Object.entries(SPECS)) {
		const method: unknown = copy[key];
		if (typeof method !== 'function') continue;
		copy[key] = traceCall(
			(...args) => Promise.resolve(method.apply(server, args)),
			on,
			options,
		);
	}
	return Object.freeze(copy) as S;
}
