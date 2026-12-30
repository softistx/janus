import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test';
import * as realDns from 'node:dns/promises';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import * as realHttps from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clientId, setup } from '../../test/flow';

// The real default transport: the address guard and the pinned HTTPS request,
// no injected `fetch`. Only the network edge is replaced: the name resolves to
// a public address, and the request to it lands on a local TLS server.
const NAME = 'client.example.test';
const realLookup = realDns.lookup;
const realRequest = realHttps.request;

describe('backchannelLogout: the real default transport', () => {
	let server: realHttps.Server;
	const received: { type: string; length: string; body: string }[] = [];
	const connected: { host?: unknown; servername?: unknown }[] = [];

	beforeAll(async () => {
		const dir = mkdtempSync(join(tmpdir(), 'janus-oidc-bcl-'));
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
			`subjectAltName=DNS:${NAME}`,
		]);
		if (made.exitCode !== 0) throw new Error(made.stderr.toString());
		const ca = readFileSync(cert);
		server = realHttps.createServer(
			{ key: readFileSync(key), cert: ca },
			(req, res) => {
				const chunks: Buffer[] = [];
				req.on('data', (chunk: Buffer) => chunks.push(chunk));
				req.on('end', () => {
					received.push({
						type: req.headers['content-type'] ?? '',
						length: req.headers['content-length'] ?? '',
						body: Buffer.concat(chunks).toString(),
					});
					res.writeHead(200).end();
				});
			},
		);
		await new Promise<void>((resolve) =>
			server.listen(0, '127.0.0.1', resolve),
		);
		const port = (server.address() as AddressInfo).port;
		rmSync(dir, { recursive: true });
		void mock.module('node:dns/promises', () => ({
			...realDns,
			lookup: async () => [{ address: '93.184.216.34', family: 4 }],
		}));
		void mock.module('node:https', () => ({
			...realHttps,
			request: (options: object, callback: never) => {
				const { host, servername } = options as {
					host?: unknown;
					servername?: unknown;
				};
				connected.push({ host, servername });
				return realRequest(
					{ ...options, host: '127.0.0.1', port, ca },
					callback,
				);
			},
		}));
	});
	afterAll(() => {
		server.closeAllConnections();
		server.close();
		void mock.module('node:dns/promises', () => ({
			...realDns,
			lookup: realLookup,
		}));
		void mock.module('node:https', () => ({
			...realHttps,
			request: realRequest,
		}));
	});

	test('POSTs logout_token as a form body that the client receives', async () => {
		const env = await setup({ backchannelLogout: { retries: 0 } });
		await env.store.upsertClient({
			id: clientId,
			name: 'Example client',
			redirectUris: [`https://${NAME}/callback`],
			source: 'registered',
			createdAt: new Date(),
			expiresAt: null,
			backchannelLogoutUri: `https://${NAME}/backchannel`,
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({ outcome: 'delivered', status: 200 });
		// connected to the address the guard checked, the name kept for the certificate
		expect(connected).toEqual([{ host: '93.184.216.34', servername: NAME }]);
		const [got] = received;
		expect(got?.type).toBe('application/x-www-form-urlencoded');
		expect(Number(got?.length)).toBeGreaterThan(0);
		const token = new URLSearchParams(got?.body).get('logout_token');
		expect(token?.split('.')).toHaveLength(3);
	});
});
