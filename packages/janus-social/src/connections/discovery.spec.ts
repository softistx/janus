import { describe, expect, test } from 'bun:test';
import { fixedClock } from '@softistx/janus';
import { rejection } from '../../test/oidc-server';
import {
	answer,
	DISCOVERY,
	ISSUER,
	metadata,
	reasonOf,
	serversOver,
} from './server.fixtures';

const found = (over: Record<string, unknown> = {}) => ({
	[DISCOVERY]: answer(metadata(over)),
});

describe('connectionServers discovery', () => {
	test('returns the metadata, and the same object while it is cached', async () => {
		const { servers, calls } = serversOver(found());
		const one = await servers({ issuer: ISSUER });
		const two = await servers({ issuer: ISSUER });
		expect(one.as.token_endpoint).toBe(`${ISSUER}/token`);
		expect(two.as).toBe(one.as);
		expect(calls).toEqual([DISCOVERY]);
	});

	test('accepts public PAR and userinfo endpoints', async () => {
		const { servers } = serversOver(
			found({
				pushed_authorization_request_endpoint: `${ISSUER}/par`,
				userinfo_endpoint: `${ISSUER}/userinfo`,
			}),
		);
		expect((await servers({ issuer: ISSUER })).as.issuer).toBe(ISSUER);
	});

	test('refuses an issuer that differs from the configured one', async () => {
		const { servers } = serversOver(found({ issuer: 'https://evil.test' }));
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('refuses a trailing-slash difference, byte for byte', async () => {
		const { servers } = serversOver(found({ issuer: `${ISSUER}/` }));
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('refuses an http token endpoint', async () => {
		const { servers } = serversOver(
			found({ token_endpoint: 'http://idp.acme.test/token?x=SECRET' }),
		);
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('refuses a jwks_uri on the metadata address', async () => {
		const { servers } = serversOver(
			found({ jwks_uri: 'https://169.254.169.254/keys?token=SECRET' }),
		);
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('refuses a private PAR endpoint', async () => {
		const { servers } = serversOver(
			found({ pushed_authorization_request_endpoint: 'https://10.0.0.5/par' }),
		);
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('refuses a private userinfo endpoint', async () => {
		const { servers } = serversOver(
			found({ userinfo_endpoint: 'https://192.168.1.2/me' }),
		);
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('refuses a missing endpoint', async () => {
		const { servers } = serversOver(found({ jwks_uri: undefined }));
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('the application allowUrl hook narrows the endpoints too', async () => {
		const { servers } = serversOver(found(), {
			allowUrl: (url) => url.pathname !== '/token',
		});
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('refuses an algorithm list that holds none', async () => {
		const { servers } = serversOver(
			found({ id_token_signing_alg_values_supported: ['RS256', 'none'] }),
		);
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('refuses metadata over 64 KiB', async () => {
		const { servers } = serversOver(found({ padding: 'x'.repeat(70 * 1024) }));
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('refused');
	});

	test('an unreachable provider is unreachable, and not asked again for 30 s', async () => {
		const clock = fixedClock(1_000_000);
		const fake = serversOver({}, { clock });
		const down = async () => {
			throw new TypeError('fetch failed');
		};
		fake.table[DISCOVERY] = down;
		expect(await reasonOf(fake.servers({ issuer: ISSUER }))).toBe(
			'unreachable',
		);
		clock.advance(29_999);
		expect(await reasonOf(fake.servers({ issuer: ISSUER }))).toBe(
			'unreachable',
		);
		expect(fake.calls).toEqual([DISCOVERY]);
		fake.table[DISCOVERY] = answer(metadata());
		clock.advance(1);
		expect((await fake.servers({ issuer: ISSUER })).as.issuer).toBe(ISSUER);
		expect(fake.calls).toEqual([DISCOVERY, DISCOVERY]);
	});

	test('a refusal is cooled down like any failure', async () => {
		const clock = fixedClock(1_000_000);
		const { servers, calls } = serversOver(
			found({ jwks_uri: 'https://127.0.0.1/keys' }),
			{ clock },
		);
		await rejection(servers({ issuer: ISSUER }));
		await rejection(servers({ issuer: ISSUER }));
		expect(calls).toEqual([DISCOVERY]);
	});
});
