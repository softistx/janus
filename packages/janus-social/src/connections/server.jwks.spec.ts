import { afterEach, describe, expect, setSystemTime, test } from 'bun:test';
import { rejection } from '../../test/oidc-server';
import { type Kid, keyServer, processed } from './jwks.fixtures';
import { ISSUER, JWKS, reasonOf, serversOver } from './server.fixtures';

/**
 * What oauth4webapi 3.8.8 does, measured here (it reads `Date.now()`, which
 * `setSystemTime` moves; it keeps one key set per `as` object):
 * - the key set is fetched on the first verification and kept for 300 s;
 * - a `kid` the set lacks refetches it only when the set is 60 s old or more;
 * - a set 300 s old or more is dropped before use.
 */
const T0 = 1_800_000_000_000;

async function setup() {
	setSystemTime(new Date(T0));
	const { server, table } = keyServer();
	const fake = serversOver(table);
	const connection = await fake.servers({ issuer: ISSUER });
	const jwksCalls = () => fake.calls.filter((url) => url === JWKS).length;
	const verify = async (kid: Kid) =>
		connection.verifySignature(await processed(connection.as, kid));
	const at = (seconds: number) => setSystemTime(new Date(T0 + seconds * 1000));
	return { server, verify, jwksCalls, at };
}

afterEach(() => setSystemTime());

describe('connection server signature check', () => {
	test('fetches the key set once and keeps it', async () => {
		const { verify, jwksCalls, at } = await setup();
		await verify('k1');
		at(120);
		await verify('k1');
		expect(jwksCalls()).toBe(1);
	});

	test('a token signed by a key the set does not hold is refused', async () => {
		const { server, verify } = await setup();
		server.published = ['k2']; // the token below says k1 but k2 is published
		expect(await reasonOf(verify('k1'))).toBe('refused');
	});

	test('an unknown kid refetches the key set once it is 60 s old', async () => {
		const { server, verify, jwksCalls, at } = await setup();
		await verify('k1');
		server.published = ['k1', 'k2'];
		at(60);
		await verify('k2');
		expect(jwksCalls()).toBe(2);
	});

	test('an unknown kid under 60 s is refused without a refetch', async () => {
		const { server, verify, jwksCalls, at } = await setup();
		await verify('k1');
		server.published = ['k1', 'k2'];
		at(59);
		expect(await reasonOf(verify('k2'))).toBe('refused');
		expect(jwksCalls()).toBe(1);
	});

	test('a key the provider revoked is still trusted for 299 s, and refused from 300 s', async () => {
		const { server, verify, jwksCalls, at } = await setup();
		await verify('k1');
		server.published = ['k2'];
		at(299);
		await verify('k1');
		expect(jwksCalls()).toBe(1);
		at(300);
		expect(await reasonOf(verify('k1'))).toBe('refused');
		expect(jwksCalls()).toBe(2);
	});

	test('a key set past 300 s is fetched again even for a known kid', async () => {
		const { verify, jwksCalls, at } = await setup();
		await verify('k1');
		at(300);
		await verify('k1');
		expect(jwksCalls()).toBe(2);
	});

	test('a key set over 256 KiB is refused, one under it is read', async () => {
		setSystemTime(new Date(T0));
		const { table } = keyServer();
		const real = table[JWKS];
		const fake = serversOver({
			...table,
			[JWKS]: async () => {
				const body = (await (await real()).json()) as { keys: unknown[] };
				return new Response(
					JSON.stringify({ ...body, pad: 'x'.repeat(100 * 1024) }),
					{ headers: { 'content-type': 'application/json' } },
				);
			},
		});
		const connection = await fake.servers({ issuer: ISSUER });
		// 100 KiB is over the 64 KiB metadata cap, under the 256 KiB key cap.
		await connection.verifySignature(await processed(connection.as, 'k1'));
		const huge = serversOver({
			...table,
			[JWKS]: () =>
				new Response(`{"keys":[],"pad":"${'x'.repeat(300 * 1024)}"}`, {
					headers: { 'content-type': 'application/json' },
				}),
		});
		const other = await huge.servers({ issuer: ISSUER });
		const failure = await rejection(
			other.verifySignature(await processed(other.as, 'k1')),
		);
		expect((failure as { reason?: string }).reason).toBe('refused');
	});
});
