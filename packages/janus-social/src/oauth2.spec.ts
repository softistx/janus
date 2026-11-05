import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { json, startFake } from '../test/fake-provider';
import { approved, FLOW, rejection } from '../test/oidc-server';
import { oauth2Provider } from './oauth2';
import type { OAuth2ProviderOptions } from './options';

const credentials = {
	clientId: 'o2-client',
	clientSecret: 'o2-secret',
	redirectUri: 'https://app.example.test/auth/custom/callback',
};

const fake = startFake();
afterAll(() => fake.close());

beforeEach(() => {
	fake.calls.length = 0;
	fake.offline = false;
	fake.on('oauth.example.test', '/token', (call) =>
		call.form.get('code') === 'good-code'
			? json({ access_token: 'at-1', token_type: 'Bearer' })
			: json({ error: 'invalid_grant' }, 400),
	);
});

function provider(extra: Partial<OAuth2ProviderOptions> = {}) {
	return oauth2Provider({
		...credentials,
		authorizationEndpoint: 'https://oauth.example.test/authorize',
		tokenEndpoint: 'https://oauth.example.test/token',
		scopes: ['profile'],
		fetch: fake.fetch,
		identity: async () => ({
			accountId: 'u-1',
			email: null,
			emailVerified: false,
		}),
		...extra,
	});
}

describe('oauth2Provider', () => {
	test('builds the URL with PKCE and state but no nonce or openid', async () => {
		const url = await provider().authorizationUrl(FLOW);
		expect(url.origin + url.pathname).toBe(
			'https://oauth.example.test/authorize',
		);
		expect(url.searchParams.get('scope')).toBe('profile');
		expect(url.searchParams.get('code_challenge_method')).toBe('S256');
		expect(url.searchParams.has('nonce')).toBe(false);
	});

	test('hands identity the access token and the fetch in use', async () => {
		let seen: [string, unknown] | undefined;
		const p = provider({
			identity: async (token, fetchWith) => {
				seen = [token, fetchWith];
				return { accountId: 'u-1', email: 'a@b.test', emailVerified: true };
			},
		});
		expect(await p.exchange({ callback: approved(), ...FLOW })).toEqual({
			accountId: 'u-1',
			email: 'a@b.test',
			emailVerified: true,
		});
		expect(seen?.[0]).toBe('at-1');
		expect(typeof seen?.[1]).toBe('function');
	});

	test('sends the secret in the body, or in a Basic header', async () => {
		await provider().exchange({ callback: approved(), ...FLOW });
		const post = fake.calls.find((c) => c.path === '/token');
		expect(post?.form.get('client_secret')).toBe('o2-secret');
		fake.calls.length = 0;
		await provider({ clientAuthentication: 'basic' }).exchange({
			callback: approved(),
			...FLOW,
		});
		const basic = fake.calls.find((c) => c.path === '/token');
		expect(basic?.form.has('client_secret')).toBe(false);
		expect(basic?.headers.get('authorization')).toStartWith('Basic ');
	});

	test('a refused code, a failing identity and a down network are PROVIDER_ERROR', async () => {
		const refused = await rejection(
			provider().exchange({ callback: approved('bad'), ...FLOW }),
		);
		expect((refused as SocialError).code).toBe('PROVIDER_ERROR');
		expect((refused as SocialError).reason).toBe('refused');

		const broken = provider({
			identity: async () => {
				throw new Error('boom');
			},
		});
		const failed = await rejection(
			broken.exchange({ callback: approved(), ...FLOW }),
		);
		expect((failed as SocialError).code).toBe('PROVIDER_ERROR');
		expect((failed as SocialError).cause).toEqual({ name: 'Error' });

		fake.offline = true;
		const down = await rejection(
			provider().exchange({ callback: approved(), ...FLOW }),
		);
		expect((down as SocialError).reason).toBe('unreachable');
	});

	test('a SocialError from identity passes through as it is', async () => {
		const own = new SocialError('PROVIDER_ERROR', 'mine', { reason: 'denied' });
		const p = provider({
			identity: async () => {
				throw own;
			},
		});
		expect(await rejection(p.exchange({ callback: approved(), ...FLOW }))).toBe(
			own,
		);
	});

	test('refuses options it cannot use', () => {
		const base = {
			...credentials,
			authorizationEndpoint: 'https://oauth.example.test/authorize',
			tokenEndpoint: 'https://oauth.example.test/token',
			scopes: ['profile'],
			identity: async () => ({
				accountId: 'x',
				email: null,
				emailVerified: false,
			}),
		};
		const with_ = (patch: Record<string, unknown>) => () =>
			oauth2Provider({ ...base, ...patch } as never);
		expect(with_({ tokenEndpoint: 'http://oauth.example.test/token' })).toThrow(
			TypeError,
		);
		expect(with_({ authorizationEndpoint: 'nope' })).toThrow(TypeError);
		expect(with_({ identity: undefined })).toThrow(TypeError);
		expect(with_({ scopes: 'profile' })).toThrow(TypeError);
		expect(with_({ clientAuthentication: 'jwt' })).toThrow(TypeError);
		expect(with_({})).not.toThrow();
	});
});

describe('oauth2Provider timeout', () => {
	const never = () => new Promise<Response>(() => {});

	test('a token endpoint that never answers is unreachable', async () => {
		fake.on('oauth.example.test', '/token', never);
		const error = await rejection(
			provider({ timeout: 50 }).exchange({ callback: approved(), ...FLOW }),
		);
		expect((error as SocialError).code).toBe('PROVIDER_ERROR');
		expect((error as SocialError).reason).toBe('unreachable');
	});

	test('a request made by identity with the given fetch times out too', async () => {
		fake.on('oauth.example.test', '/me', never);
		const p = provider({
			timeout: 50,
			identity: async (_token, fetchWith) => {
				await fetchWith('https://oauth.example.test/me');
				return { accountId: 'u-1', email: null, emailVerified: false };
			},
		});
		const error = await rejection(
			p.exchange({ callback: approved(), ...FLOW }),
		);
		expect((error as SocialError).reason).toBe('unreachable');
	});

	test('refuses a timeout that is not a positive number', () => {
		for (const timeout of [0, -1, Number.NaN, '5' as never]) {
			expect(() => provider({ timeout })).toThrow(TypeError);
		}
	});
});

describe('oauth2Provider keeps no raw error', () => {
	test('an identity error that embeds the token is scrubbed', async () => {
		const p = provider({
			identity: async (accessToken) => {
				throw new Error('LEAK-ACCESS', { cause: { accessToken } });
			},
		});
		const error = (await rejection(
			p.exchange({ callback: approved(), ...FLOW }),
		)) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
		const seen = `${JSON.stringify(error, Object.getOwnPropertyNames(error))}${JSON.stringify(error.cause)}${error.message}`;
		expect(seen).not.toContain('LEAK-');
		expect(seen).not.toContain('at-1');
	});
});
