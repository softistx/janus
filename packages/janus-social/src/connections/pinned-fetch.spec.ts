import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type TlsServer, tlsServer } from '../../test/tls-server';
import { pinnedFetch, proxied } from './pinned-fetch';

// A name no resolver knows: only the pin can lead a request for it to the server.
const NAME = 'idp.pinned.test';
const json = { 'content-type': 'application/json' };

let server: TlsServer;
beforeAll(async () => {
	server = await tlsServer([NAME, 'localhost'], (path) =>
		path === '/moved'
			? { status: 302, headers: { location: 'https://elsewhere.test/' } }
			: path === '/empty'
				? { status: 204, headers: {} }
				: { status: 200, headers: json, body: '{"a":1}' },
	);
});
afterAll(() => server.close());

const within = (ms: number) => ({ signal: AbortSignal.timeout(ms) });

describe('pinnedFetch', () => {
	test('connects to the pinned address and keeps the name for TLS and Host', async () => {
		const send = pinnedFetch(['127.0.0.1'], { ca: server.ca });
		const response = await send(`https://${NAME}:${server.port}/token?x=1`, {
			method: 'POST',
			body: new URLSearchParams({ code: 'c' }),
			headers: { accept: 'application/json' },
			...within(5_000),
		});
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('application/json');
		expect(await response.json()).toEqual({ a: 1 });
		expect(server.seen.at(-1)).toEqual({
			method: 'POST',
			path: '/token?x=1',
			host: `${NAME}:${server.port}`,
			serverName: NAME,
			acceptEncoding: 'identity',
			body: 'code=c',
		});
	});

	test('never asks the resolver again: a name that resolves to the server is not reached through another pin', async () => {
		// `localhost` resolves to the server; the pin says an address where nothing answers.
		const before = server.seen.length;
		const send = pinnedFetch(['192.0.2.1'], { ca: server.ca });
		const failure = await send(
			`https://localhost:${server.port}/token`,
			within(700),
		).then(
			() => undefined,
			(error: unknown) => error,
		);
		expect(failure).toBeDefined();
		expect(server.seen).toHaveLength(before);
	});

	test('a certificate that is not the name’s is a network failure, as with fetch', async () => {
		const send = pinnedFetch(['127.0.0.1'], { ca: server.ca });
		const failure = await send(
			`https://other.pinned.test:${server.port}/token`,
			within(5_000),
		).then(
			() => undefined,
			(error: unknown) => error,
		);
		expect(failure).toBeInstanceOf(TypeError);
		expect(String((failure as Error).message)).toBe('fetch failed');
	});

	test('does not follow a redirect, and answers a bodiless status', async () => {
		const send = pinnedFetch(['127.0.0.1'], { ca: server.ca });
		const before = server.seen.length;
		const moved = await send(
			`https://${NAME}:${server.port}/moved`,
			within(5_000),
		);
		expect(moved.status).toBe(302);
		await moved.body?.cancel();
		expect(server.seen).toHaveLength(before + 1);
		const empty = await send(
			`https://${NAME}:${server.port}/empty`,
			within(5_000),
		);
		expect(empty.status).toBe(204);
		expect(empty.body).toBeNull();
	});

	test('a stopped signal ends the request with its reason', async () => {
		const send = pinnedFetch(['127.0.0.1'], { ca: server.ca });
		const stopped = AbortSignal.abort(new Error('stop'));
		expect(
			send(`https://${NAME}:${server.port}/token`, { signal: stopped }),
		).rejects.toThrow('stop');
	});
});

describe('proxied', () => {
	const env = (name: string, value: string) => (asked: string) =>
		asked === name ? value : undefined;

	test('an HTTPS proxy in the environment, in either case', () => {
		expect(proxied(() => undefined)).toBe(false);
		expect(proxied(env('HTTPS_PROXY', ''))).toBe(false);
		expect(proxied(env('HTTP_PROXY', 'http://proxy.test:3128'))).toBe(false);
		expect(proxied(env('HTTPS_PROXY', 'http://proxy.test:3128'))).toBe(true);
		expect(proxied(env('https_proxy', 'http://proxy.test:3128'))).toBe(true);
	});
});
