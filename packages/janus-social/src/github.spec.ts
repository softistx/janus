import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { type Fake, json, startFake } from './fake-provider.fixtures';
import { github } from './github';
import { approved, FLOW, rejection } from './oidc-server.fixtures';

const credentials = {
	clientId: 'gh-client',
	clientSecret: 'gh-secret',
	redirectUri: 'https://app.example.test/auth/github/callback',
};

const fake = startFake();
afterAll(() => fake.close());

let emails: unknown;
beforeEach(() => {
	fake.calls.length = 0;
	emails = [
		{ email: 'ada@example.test', primary: true, verified: true },
		{ email: 'other@example.test', primary: false, verified: true },
	];
	routes(fake, () => emails);
});

function routes(on: Fake, answerEmails: () => unknown) {
	on.on('github.com', '/login/oauth/access_token', (call) =>
		call.form.get('code') === 'good-code'
			? json({
					access_token: 'gho_token',
					token_type: 'bearer',
					scope: 'read:user,user:email',
				})
			: json({ error: 'bad_verification_code' }),
	);
	on.on('api.github.com', '/user', (call) =>
		call.headers.get('authorization') === 'Bearer gho_token'
			? json({
					id: 583231,
					name: 'Ada',
					avatar_url: 'https://avatars.example.test/1',
				})
			: json({ message: 'Bad credentials' }, 401),
	);
	on.on('api.github.com', '/user/emails', () => json(answerEmails()));
}

const provider = () => github({ ...credentials, fetch: fake.fetch });

async function reasonOf(run: Promise<unknown>) {
	const error = await rejection(run);
	expect(error).toBeInstanceOf(SocialError);
	return (error as SocialError).reason;
}

describe('github', () => {
	test('asks for the user and e-mail scopes with PKCE and no nonce', async () => {
		const url = await provider().authorizationUrl(FLOW);
		expect(url.origin + url.pathname).toBe(
			'https://github.com/login/oauth/authorize',
		);
		expect(url.searchParams.get('scope')).toBe('read:user user:email');
		expect(url.searchParams.get('code_challenge_method')).toBe('S256');
		expect(url.searchParams.get('state')).toBe(FLOW.state);
		expect(url.searchParams.has('nonce')).toBe(false);
	});

	test('answers the numeric id, the primary verified e-mail, name and avatar', async () => {
		expect(
			await provider().exchange({ callback: approved(), ...FLOW }),
		).toEqual({
			accountId: '583231',
			email: 'ada@example.test',
			emailVerified: true,
			name: 'Ada',
			picture: 'https://avatars.example.test/1',
		});
	});

	test('redeems the code with the verifier and the secret', async () => {
		await provider().exchange({ callback: approved(), ...FLOW });
		const token = fake.calls.find(
			(c) => c.path === '/login/oauth/access_token',
		);
		expect(token?.form.get('code_verifier')).toBe(FLOW.codeVerifier);
		expect(token?.form.get('client_secret')).toBe('gh-secret');
		expect(token?.headers.get('accept')).toContain('application/json');
	});

	test('calls the API as GitHub asks: bearer token, user agent, JSON accept', async () => {
		await provider().exchange({ callback: approved(), ...FLOW });
		for (const call of fake.calls.filter((c) => c.host === 'api.github.com')) {
			expect(call.headers.get('authorization')).toBe('Bearer gho_token');
			expect(call.headers.get('user-agent')).toBeTruthy();
			expect(call.headers.get('accept')).toBe('application/vnd.github+json');
		}
	});

	test('a primary address that is not verified is no e-mail', async () => {
		emails = [
			{ email: 'ada@example.test', primary: true, verified: false },
			{ email: 'other@example.test', primary: false, verified: true },
		];
		const identity = await provider().exchange({
			callback: approved(),
			...FLOW,
		});
		expect(identity.email).toBeNull();
		expect(identity.emailVerified).toBe(false);
	});

	test('no primary address, or no addresses, is no e-mail', async () => {
		emails = [{ email: 'other@example.test', primary: false, verified: true }];
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW })).email,
		).toBeNull();
		emails = [];
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW })).email,
		).toBeNull();
		emails = { message: 'not a list' };
		expect(
			(await provider().exchange({ callback: approved(), ...FLOW })).email,
		).toBeNull();
	});

	test('a refused code is refused, also when GitHub answers 200 with an error', async () => {
		expect(
			await reasonOf(
				provider().exchange({ callback: approved('bad'), ...FLOW }),
			),
		).toBe('refused');
	});

	test('an API refusal is refused, and an id that is no number too', async () => {
		fake.on('api.github.com', '/user', () => json({ message: 'nope' }, 403));
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
		fake.on('api.github.com', '/user', () => json({ id: 'abc' }));
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('refused');
	});

	test('access_denied is denied', async () => {
		const callback = new URLSearchParams({
			error: 'access_denied',
			state: FLOW.state,
		});
		expect(await reasonOf(provider().exchange({ callback, ...FLOW }))).toBe(
			'denied',
		);
	});

	test('an unreachable GitHub is unreachable', async () => {
		fake.offline = true;
		expect(
			await reasonOf(provider().exchange({ callback: approved(), ...FLOW })),
		).toBe('unreachable');
		fake.offline = false;
	});
});
