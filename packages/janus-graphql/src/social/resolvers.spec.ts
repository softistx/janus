import { describe, expect, it } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	type SocialIdentity,
	type SocialProvider,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import { janusSocialTypeDefs, socialResolvers } from './index';

const ada: SocialIdentity = {
	accountId: 'google-ada-4242',
	email: 'ada@example.test',
	emailVerified: true,
	name: 'Ada Lovelace',
};

/** A provider that does no HTTP: the identity (or error) a callback's `code` is traded for. */
function fakeGoogle() {
	const answers = new Map<string, SocialIdentity | Error>();
	const provider: SocialProvider = {
		async authorizationUrl({ state }) {
			return new URL(`https://google.test/authorize?state=${state}`);
		},
		async exchange({ callback, state }) {
			if (callback.get('state') !== state) throw new Error('state mismatch');
			const answer = answers.get(callback.get('code') ?? '');
			if (answer === undefined) throw new Error('invalid_grant');
			if (answer instanceof Error) throw answer;
			return answer;
		},
	};
	return { provider, answers };
}

function setup() {
	const clock = fixedClock(Date.UTC(2026, 10, 4));
	const google = fakeGoogle();
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		social: {
			providers: { google: google.provider },
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
		},
	});
	const typeDefs = /* GraphQL */ `
		type Query { hello: String! }
		type Mutation { noop: Boolean }
		extend type SocialSignedIn { user: Viewer! }
		type Viewer { email: String! }
	`;
	const resolvers = {
		...socialResolvers({ auth }),
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		SocialSignedIn: { user: (r: { user: { email: string } }) => r.user },
	};
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, janusSocialTypeDefs, typeDefs],
			resolvers: resolvers as never,
		}),
		plugins: [useJanus({ auth, clock })],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	const ask = async (
		query: string,
		headers: Record<string, string> = {},
		variables?: Record<string, unknown>,
	) => {
		const response = await yoga.fetch('http://yoga.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query, variables }),
		});
		return {
			status: response.status,
			cookies: response.headers.getSetCookie(),
			text: await response.clone().text(),
			body: (await response.json()) as {
				// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
				data?: Record<string, any> | null;
				errors?: { message: string; extensions?: Record<string, unknown> }[];
			},
		};
	};
	return { auth, clock, google, ask };
}

const START = `mutation($p: String!, $r: String) { socialSignInStart(provider: $p, returnTo: $r) { url flow expiresAt } }`;
const COMPLETE = `mutation($u: String!, $f: String!) { socialSignInComplete(callbackUrl: $u, flow: $f) {
	__typename
	... on SocialSignedIn { userId created linked newDevice returnTo user { email } }
	... on SocialSecondFactor { challenge }
	... on SocialLinked { returnTo link { provider accountId email linkedAt } }
} }`;
const LINK = `mutation { linkSocial(provider: "google", returnTo: "/settings") { url flow expiresAt } }`;

type Harness = ReturnType<typeof setup>;

/** Starts, has Google answer `identity`, and builds the callback URL the browser brings back. */
async function callback(
	h: Harness,
	identity: SocialIdentity,
	returnTo?: string,
) {
	const started = await h.ask(START, {}, { p: 'google', r: returnTo ?? null });
	const start = started.body.data?.['socialSignInStart'];
	h.google.answers.set('c1', identity);
	const state = new URL(start.url).searchParams.get('state');
	return {
		flow: start.flow as string,
		url: `https://app.test/cb?code=c1&state=${state}`,
	};
}

const cookieOf = (cookies: string[]) => (cookies[0] ?? '').split(';')[0] ?? '';

describe('socialResolvers', () => {
	it('starts a flow: the url, the flow and its expiry, and no cookie', async () => {
		const h = setup();
		const { body, cookies } = await h.ask(
			START,
			{},
			{ p: 'google', r: '/home' },
		);
		const start = body.data?.['socialSignInStart'];
		expect(start.url).toStartWith('https://google.test/authorize?state=');
		expect(start.flow.length).toBeGreaterThan(20);
		expect(new Date(start.expiresAt).getTime()).toBeGreaterThan(
			Date.UTC(2026, 10, 4),
		);
		expect(cookies).toEqual([]);
	});

	it('completes a sign-up: a session cookie that signs the next request in', async () => {
		const h = setup();
		const { flow, url } = await callback(h, ada, '/home');
		const done = await h.ask(COMPLETE, {}, { u: url, f: flow });
		expect(done.body.data?.['socialSignInComplete']).toMatchObject({
			__typename: 'SocialSignedIn',
			created: true,
			returnTo: '/home',
			user: { email: 'ada@example.test' },
		});
		expect(done.cookies).toHaveLength(1);
		expect(done.cookies[0]).toStartWith(`${h.auth.cookie.name}=`);
		expect(done.cookies[0]).toContain('HttpOnly');

		const links = await h.ask('{ socialLinks { provider email } }', {
			cookie: cookieOf(done.cookies),
		});
		expect(links.body.data?.['socialLinks']).toEqual([
			{ provider: 'google', email: 'ada@example.test' },
		]);
	});

	it('links an account to a signed-in user, and unlinks it', async () => {
		const h = setup();
		const { session } = await signedUpWithPassword(h);
		const cookie = { cookie: `${h.auth.cookie.name}=${session}` };

		const link = await h.ask(LINK, cookie);
		const start = link.body.data?.['linkSocial'];
		h.google.answers.set('c2', ada);
		const state = new URL(start.url).searchParams.get('state');
		const done = await h.ask(COMPLETE, cookie, {
			u: `https://app.test/cb?code=c2&state=${state}`,
			f: start.flow,
		});
		const linked = done.body.data?.['socialSignInComplete'];
		expect(linked.__typename).toBe('SocialLinked');
		expect(linked.returnTo).toBe('/settings');
		expect(linked.link.accountId).toBe(ada.accountId);
		expect(done.cookies).toEqual([]);

		const unlink = await h.ask(
			`mutation { unlinkSocial(provider: "google", accountId: "${ada.accountId}") }`,
			cookie,
		);
		expect(unlink.body.data?.['unlinkSocial']).toBe(true);
		expect(
			(await h.ask('{ socialLinks { provider } }', cookie)).body.data?.[
				'socialLinks'
			],
		).toEqual([]);
	});

	it('refuses linkSocial, unlinkSocial and socialLinks to an anonymous request: 401', async () => {
		const h = setup();
		for (const query of [
			LINK,
			'mutation { unlinkSocial(provider: "google", accountId: "x") }',
			'{ socialLinks { provider } }',
		]) {
			const { status, body } = await h.ask(query);
			expect(status).toBe(401);
			expect(body.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
		}
	});

	it('asks a step-up of a session older than ten minutes: 403 STEP_UP_REQUIRED', async () => {
		const h = setup();
		const { session } = await signedUpWithPassword(h);
		h.clock.advance(11 * 60_000);
		const { status, body } = await h.ask(LINK, {
			cookie: `${h.auth.cookie.name}=${session}`,
		});
		expect(status).toBe(403);
		expect(body.errors?.[0]?.extensions?.['code']).toBe('STEP_UP_REQUIRED');
	});

	it('refuses the last way to sign in: 409 LAST_SIGN_IN_METHOD', async () => {
		const h = setup();
		const { flow, url } = await callback(h, ada);
		const done = await h.ask(COMPLETE, {}, { u: url, f: flow });
		const { status, body } = await h.ask(
			`mutation { unlinkSocial(provider: "google", accountId: "${ada.accountId}") }`,
			{ cookie: cookieOf(done.cookies) },
		);
		expect(status).toBe(409);
		expect(body.errors?.[0]?.extensions?.['code']).toBe('LAST_SIGN_IN_METHOD');
	});

	describe('masking', () => {
		it('answers a provider failure 502, with the flow spent and the returnTo, and nothing of the cause', async () => {
			const h = setup();
			const { flow, url } = await callback(h, ada, '/home');
			h.google.answers.set(
				'c1',
				new Error('token response access_token=SECRET-TOKEN'),
			);
			const { status, body, text, cookies } = await h.ask(
				COMPLETE,
				{},
				{ u: url, f: flow },
			);
			expect(status).toBe(502);
			expect(body.errors?.[0]?.message).toBe('Bad gateway');
			expect(body.errors?.[0]?.extensions).toEqual({
				code: 'PROVIDER_ERROR',
				returnTo: '/home',
				flowSpent: true,
			});
			expect(text).not.toContain('SECRET-TOKEN');
			expect(text).not.toContain(ada.accountId);
			expect(text).not.toContain(ada.email as string);
			expect(cookies).toEqual([]);
		});

		it('answers a foreign state FLOW_MISMATCH with flowSpent false and no returnTo', async () => {
			const h = setup();
			const { flow } = await callback(h, ada, '/home');
			const { status, body } = await h.ask(
				COMPLETE,
				{},
				{
					u: 'https://app.test/cb?code=c1&state=forged',
					f: flow,
				},
			);
			expect(status).toBe(400);
			const extensions = body.errors?.[0]?.extensions;
			expect(extensions?.['code']).toBe('FLOW_MISMATCH');
			expect(extensions?.['flowSpent']).toBe(false);
			expect(extensions).not.toHaveProperty('returnTo');
		});

		it('answers a returnTo off this site RETURN_TO_INVALID, 400', async () => {
			const h = setup();
			const { status, body } = await h.ask(
				START,
				{},
				{ p: 'google', r: 'https://evil.test' },
			);
			expect(status).toBe(400);
			expect(body.errors?.[0]?.extensions?.['code']).toBe('RETURN_TO_INVALID');
		});

		it('answers an unknown provider 404 SOCIAL_PROVIDER_UNKNOWN', async () => {
			const h = setup();
			const { status, body } = await h.ask(
				START,
				{},
				{ p: 'myspace', r: null },
			);
			expect(status).toBe(404);
			expect(body.errors?.[0]?.extensions?.['code']).toBe(
				'SOCIAL_PROVIDER_UNKNOWN',
			);
		});

		it('answers a callbackUrl that is not a URL BAD_USER_INPUT, 400, without echoing it', async () => {
			const h = setup();
			const { status, body, text } = await h.ask(
				COMPLETE,
				{},
				{ u: 'http://', f: 'x' },
			);
			expect(status).toBe(400);
			expect(body.errors?.[0]?.extensions?.['code']).toBe('BAD_USER_INPUT');
			expect(text).not.toContain('http://"');
		});
	});
});

/** A user who signed up with a password: a session token that is fresh now. */
async function signedUpWithPassword(h: Harness) {
	const { token } = await h.auth.signUp({
		email: 'grace@example.test',
		name: 'Grace',
		password: 'correct horse',
	});
	return { session: token };
}
