import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TLSSocket } from 'node:tls';
import { readCapped } from '../body';
import { defaultTransport, pinnedTransport } from './pinned';

// `rebind.test` never resolves (RFC 6761): an answer proves the connection
// went to the checked address, with the name kept for SNI and `Host`.
const NAME = 'rebind.test';
const init: RequestInit = {
	method: 'GET',
	headers: { accept: 'application/json' },
	redirect: 'manual',
};

describe('the pinned transport', () => {
	let server: Server;
	let port: number;
	let ca: Buffer;
	const seen: { host: string; sni: string; url: string; accept: string }[] = [];

	beforeAll(async () => {
		// A throwaway certificate for the name and for the loopback address.
		const dir = mkdtempSync(join(tmpdir(), 'janus-oauth-pinned-'));
		const key = join(dir, 'key.pem');
		const cert = join(dir, 'cert.pem');
		const made = Bun.spawnSync([
			'openssl',
			'req',
			'-x509',
			'-newkey',
			'rsa:2048',
			'-nodes',
			'-days',
			'2',
			'-keyout',
			key,
			'-out',
			cert,
			'-subj',
			`/CN=${NAME}`,
			'-addext',
			`subjectAltName=DNS:${NAME},IP:127.0.0.1`,
		]);
		if (made.exitCode !== 0) throw new Error(made.stderr.toString());
		ca = readFileSync(cert);
		server = createServer({ key: readFileSync(key), cert: ca }, (req, res) => {
			seen.push({
				host: req.headers.host ?? '',
				sni: String((req.socket as TLSSocket).servername),
				url: req.url ?? '',
				accept: req.headers.accept ?? '',
			});
			if (req.url === '/moved') {
				res.writeHead(302, { location: 'https://127.0.0.1/c.json' }).end();
			} else if (req.url === '/long') {
				res.writeHead(200, { 'content-type': 'application/json' });
				res.end('x'.repeat(200_000));
			} else {
				res.writeHead(200, {
					'content-type': 'application/json',
					'cache-control': 'max-age=60',
				});
				res.end(JSON.stringify({ ok: true }));
			}
		});
		await new Promise<void>((resolve) =>
			server.listen(0, '127.0.0.1', resolve),
		);
		port = (server.address() as AddressInfo).port;
		rmSync(dir, { recursive: true });
	});
	afterAll(() => {
		server.closeAllConnections();
		server.close();
	});

	const url = (path: string) => `https://${NAME}:${port}${path}`;

	it('connects to the checked address and keeps the name for SNI and Host', async () => {
		const send = pinnedTransport({ ca });
		const response = await send(url('/c.json?v=1'), init, {
			addresses: ['127.0.0.1'],
		});
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('application/json');
		expect(response.headers.get('cache-control')).toBe('max-age=60');
		expect(await response.json()).toEqual({ ok: true });
		expect(seen.at(-1)).toEqual({
			host: `${NAME}:${port}`,
			sni: NAME,
			url: '/c.json?v=1',
			accept: 'application/json',
		});
	});
	it('refuses a certificate that is not the name’s', async () => {
		const send = pinnedTransport({ ca });
		await expect(
			send(`https://other.test:${port}/c.json`, init, {
				addresses: ['127.0.0.1'],
			}),
		).rejects.toThrow();
	});
	it('validates the certificate against the system trust by default', async () => {
		await expect(
			defaultTransport()(url('/c.json'), init, { addresses: ['127.0.0.1'] }),
		).rejects.toThrow();
	});
	it('checks an address written in the URL as an address', async () => {
		const send = pinnedTransport({ ca });
		const response = await send(`https://127.0.0.1:${port}/c.json`, init, {
			addresses: ['127.0.0.1'],
		});
		expect(response.status).toBe(200);
		await response.body?.cancel();
	});
	it('does not follow a redirect', async () => {
		const before = seen.length;
		const response = await pinnedTransport({ ca })(url('/moved'), init, {
			addresses: ['127.0.0.1'],
		});
		expect(response.status).toBe(302);
		await response.body?.cancel();
		expect(seen.length).toBe(before + 1);
	});
	it('tries the next checked address when one refuses the connection', async () => {
		// The server listens on 127.0.0.1 only: the IPv6 loopback refuses.
		const response = await pinnedTransport({ ca })(url('/c.json'), init, {
			addresses: ['::1', '127.0.0.1'],
		});
		expect(response.status).toBe(200);
		await response.body?.cancel();
	});
	it('fails when no checked address answers, or none was given', async () => {
		const send = pinnedTransport({ ca });
		await expect(
			send(url('/c.json'), init, { addresses: ['::1'] }),
		).rejects.toThrow();
		await expect(send(url('/c.json'), init, { addresses: [] })).rejects.toThrow(
			'no checked address',
		);
	});
	it('lets the reader stop a long body', async () => {
		const response = await pinnedTransport({ ca })(url('/long'), init, {
			addresses: ['127.0.0.1'],
		});
		expect(await readCapped(response, 5120)).toBeNull();
	});
	it('stops on the abort signal', async () => {
		const controller = new AbortController();
		controller.abort();
		await expect(
			pinnedTransport({ ca })(
				url('/c.json'),
				{ ...init, signal: controller.signal },
				{ addresses: ['127.0.0.1'] },
			),
		).rejects.toThrow();
	});
});

describe('the default transport', () => {
	it('uses the global fetch only when no address was checked', async () => {
		const original = globalThis.fetch;
		const urls: string[] = [];
		globalThis.fetch = Object.assign(
			async (input: string | URL | Request) => {
				urls.push(String(input));
				return new Response('{}');
			},
			{ preconnect: original.preconnect },
		);
		try {
			const send = defaultTransport();
			await send('https://client.example/c.json', init, { addresses: [] });
			expect(urls).toEqual(['https://client.example/c.json']);
			// Port 9 of the loopback refuses: the pinned path was taken, not fetch.
			await expect(
				send('https://client.example:9/c.json', init, {
					addresses: ['127.0.0.1'],
				}),
			).rejects.toThrow();
			expect(urls).toHaveLength(1);
		} finally {
			globalThis.fetch = original;
		}
	});
});
