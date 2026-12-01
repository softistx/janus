import { describe, expect, test } from 'bun:test';
import {
	createMemorySigningKeys,
	NoSigningKeyError,
} from '@softistx/janus-oauth';
import { ready, transport } from '../../test/backchannel';
import { clientId, issuer, rawOptions, setup } from '../../test/flow';
import { createOidcProvider } from '../create';

describe('backchannelLogout: wiring and requests', () => {
	test('is a TypeError without the option, or without a tokenResponse for the issuer', async () => {
		const plain = await setup();
		await expect(
			plain.oidc.backchannelLogout(plain.oauth, {
				subject: 'u',
				clientIds: [],
			}),
		).rejects.toThrow('needs the backchannelLogout option');
		const other = createOidcProvider(rawOptions({ backchannelLogout: {} }));
		await expect(
			other.backchannelLogout(plain.oauth, { subject: 'u', clientIds: [] }),
		).rejects.toThrow('no signing keys for this issuer');
	});

	test('refuses wrong options at wiring time', () => {
		for (const backchannelLogout of [
			{ retries: -1 },
			{ retries: 6 },
			{ retries: 1.5 },
			{ timeout: 'soon' as never },
			{ fetch: 'no' as never },
			{ concurrency: 0 },
			{ concurrency: 65 },
			{ concurrency: 1.5 },
			{ tokenLifetime: '11m' as never },
			{ now: 'x' as never },
		]) {
			expect(() =>
				createOidcProvider(rawOptions({ backchannelLogout })),
			).toThrow(TypeError);
		}
	});

	test('refuses a request with no subject or a bad client list', async () => {
		const env = await ready([200]);
		const call = (request: object) =>
			env.oidc.backchannelLogout(env.oauth, request as never);
		await expect(call({ subject: '', clientIds: [] })).rejects.toThrow(
			'subject',
		);
		await expect(
			call({ subject: 'u', sid: '', clientIds: [] }),
		).rejects.toThrow('sid');
		await expect(call({ subject: 'u', clientIds: 'client-1' })).rejects.toThrow(
			'clientIds',
		);
	});

	test('rejects when the issuer has no current signing key', async () => {
		const env = await ready([200]);
		const oidc = createOidcProvider(
			rawOptions({ backchannelLogout: { fetch: env.fetch } }),
		);
		oidc.tokenResponse({ issuer, keys: createMemorySigningKeys() });
		await expect(
			oidc.backchannelLogout(env.oauth, {
				subject: env.user.id,
				clientIds: [clientId],
			}),
		).rejects.toBeInstanceOf(NoSigningKeyError);
		expect(env.sent).toHaveLength(0);
	});

	test('takes the signing keys from the request, for a server wired in another process', async () => {
		const env = await ready([200]);
		const fresh = createOidcProvider(
			rawOptions({ backchannelLogout: { fetch: env.fetch } }),
		);
		const [result] = await fresh.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
			keys: env.keys,
		});
		expect(result?.outcome).toBe('delivered');
		expect(env.sent).toHaveLength(1);
	});

	describe('allowPrivateAddresses', () => {
		const loopback = 'https://127.0.0.1/logout';

		/** Runs one logout against a client on the loopback with the global fetch stubbed. */
		async function run(
			backchannelLogout: NonNullable<
				NonNullable<Parameters<typeof setup>[0]>['backchannelLogout']
			>,
		) {
			const urls: string[] = [];
			const original = globalThis.fetch;
			globalThis.fetch = Object.assign(
				async (input: string | URL | Request) => {
					urls.push(String(input));
					return new Response(null, { status: 200 });
				},
				{ preconnect: original.preconnect },
			);
			try {
				const env = await setup({ backchannelLogout });
				await env.store.upsertClient({
					id: clientId,
					name: 'Example client',
					redirectUris: ['https://client.example.test/callback'],
					source: 'registered',
					createdAt: new Date(),
					expiresAt: null,
					backchannelLogoutUri: loopback,
				});
				const [result] = await env.oidc.backchannelLogout(env.oauth, {
					subject: env.user.id,
					clientIds: [clientId],
				});
				return { result, urls };
			} finally {
				globalThis.fetch = original;
			}
		}

		test('true uses the global fetch for a private address', async () => {
			const { result, urls } = await run({
				allowPrivateAddresses: true,
				retries: 0,
			});
			expect(result?.outcome).toBe('delivered');
			expect(urls).toEqual([loopback]);
		});

		test('an explicit fetch wins over it', async () => {
			const own = transport(200);
			const { result, urls } = await run({
				allowPrivateAddresses: true,
				fetch: own.fetch,
				retries: 0,
			});
			expect(result?.outcome).toBe('delivered');
			expect(own.sent.map((one) => one.url)).toEqual([loopback]);
			expect(urls).toEqual([]);
		});

		test('left off, the guard refuses the loopback and the global fetch is not used', async () => {
			const { result, urls } = await run({ retries: 0 });
			expect(result).toMatchObject({ outcome: 'failed', error: 'blocked' });
			expect(urls).toEqual([]);
		});
	});
});
