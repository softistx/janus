/**
 * An HTTPS server on loopback for the specs of the pinned transport, with a
 * certificate made for the run by the `openssl` command: valid for the names
 * given, signed by itself, so a spec trusts it as its own authority (`ca`).
 */

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { isIP } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TLSSocket } from 'node:tls';

export interface SeenRequest {
	readonly method: string | undefined;
	readonly path: string | undefined;
	readonly host: string | undefined;
	readonly serverName: string | false | undefined;
	readonly acceptEncoding: string | undefined;
	readonly body: string;
}

export interface TlsServer {
	readonly port: number;
	/** The certificate, to trust as the authority. */
	readonly ca: string;
	readonly seen: SeenRequest[];
	close(): Promise<void>;
}

/** Starts the server on 127.0.0.1; `answer` writes each response. */
export async function tlsServer(
	names: readonly string[],
	answer: (path: string | undefined) => {
		status: number;
		headers: Record<string, string>;
		body?: string;
	},
): Promise<TlsServer> {
	const dir = mkdtempSync(join(tmpdir(), 'janus-social-tls-'));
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
		join(dir, 'key.pem'),
		'-out',
		join(dir, 'cert.pem'),
		'-subj',
		`/CN=${names[0]}`,
		'-addext',
		`subjectAltName=${names.map((name) => `${isIP(name) === 0 ? 'DNS' : 'IP'}:${name}`).join(',')}`,
	]);
	if (made.exitCode !== 0) {
		throw new Error(`openssl could not make the spec's certificate`);
	}
	const key = readFileSync(join(dir, 'key.pem'), 'utf8');
	const cert = readFileSync(join(dir, 'cert.pem'), 'utf8');
	rmSync(dir, { recursive: true, force: true });
	const seen: SeenRequest[] = [];
	const server = createServer({ key, cert }, (request, response) => {
		let body = '';
		request.on('data', (chunk) => {
			body += String(chunk);
		});
		request.on('end', () => {
			seen.push({
				method: request.method,
				path: request.url,
				host: request.headers.host,
				serverName: (request.socket as TLSSocket).servername ?? undefined,
				acceptEncoding: request.headers['accept-encoding'] as
					| string
					| undefined,
				body,
			});
			const { status, headers, body: text } = answer(request.url);
			response.writeHead(status, headers);
			response.end(text);
		});
	});
	await new Promise<void>((resolve) =>
		server.listen(0, '127.0.0.1', () => resolve()),
	);
	return {
		port: (server.address() as AddressInfo).port,
		ca: cert,
		seen,
		close: () =>
			new Promise<void>((resolve) => {
				server.closeAllConnections();
				server.close(() => resolve());
			}),
	};
}
