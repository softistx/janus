/**
 * An in-process identity provider for the specs: a `Bun.serve` that answers
 * as many hosts as a spec routes, reached through a `fetch` that rewrites
 * `https://<host>/<path>` to the local server. The package under test sees
 * only `https` URLs and its public `fetch` option, so nothing here needs
 * oauth4webapi's `allowInsecureRequests`.
 */

import type { SocialFetch } from '../src/options';

/** One request the fake received. */
export interface Call {
	readonly host: string;
	readonly path: string;
	readonly method: string;
	readonly headers: Headers;
	/** The request body read as a form, empty for a request with none. */
	readonly form: URLSearchParams;
}

export type Handler = (call: Call) => Response | Promise<Response>;

export interface Fake {
	/** Pass this as the provider's `fetch`. */
	readonly fetch: SocialFetch;
	/** Every request received, in order. */
	readonly calls: Call[];
	/** Routes `host` + `path` (exact) to `handler`; replaces an earlier route. */
	on(host: string, path: string, handler: Handler): void;
	/** While true the fetch rejects like a network that is down. */
	offline: boolean;
	close(): void;
}

/** Starts the fake; call `close()` when the spec is done. */
export function startFake(): Fake {
	const routes = new Map<string, Handler>();
	const calls: Call[] = [];
	const server = Bun.serve({
		port: 0,
		async fetch(request) {
			const url = new URL(request.url);
			const [, host = '', ...rest] = url.pathname.split('/');
			const path = `/${rest.join('/')}`;
			const call: Call = {
				host,
				path,
				method: request.method,
				headers: request.headers,
				form: new URLSearchParams(await request.text()),
			};
			calls.push(call);
			const handler = routes.get(`${host}${path}`);
			return handler === undefined
				? new Response('not routed', { status: 404 })
				: handler(call);
		},
	});
	const fake: Fake = {
		calls,
		offline: false,
		on: (host, path, handler) => void routes.set(`${host}${path}`, handler),
		close: () => void server.stop(true),
		fetch: (input, init) => {
			if (fake.offline) return Promise.reject(new TypeError('fetch failed'));
			const url = new URL(String(input instanceof Request ? input.url : input));
			return fetch(
				`http://127.0.0.1:${server.port}/${url.host}${url.pathname}${url.search}`,
				init,
			);
		},
	};
	return fake;
}

/** A JSON answer. */
export function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' },
	});
}
