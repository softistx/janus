import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { fakeProvider, social } from '../../../test/social';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { isReturnTo } from './return-to';

describe('social.start', () => {
	it('answers the provider URL, the flow, its expiry and the cookie', async () => {
		const { auth, google, clock } = social();

		const start = await auth.social.start({ provider: 'google' });

		expect(start.url).toStartWith('https://google.test/authorize?state=');
		expect(start.expiresAt.getTime()).toBe(clock.now().getTime() + 600_000);
		expect(auth.social.cookie.name).toBe('__Host-janus-social-flow');
		expect(start.setCookie).toStartWith(
			`__Host-janus-social-flow=${start.flow}; `,
		);
		expect(start.setCookie).toContain('Max-Age=600');
		expect(start.setCookie).toContain('HttpOnly');
		expect(start.setCookie).toContain('SameSite=Lax');
		expect(google.asked).toHaveLength(1);
	});

	it('derives state, nonce and the PKCE verifier from the flow secret, and never repeats them', async () => {
		const { auth, google } = social();

		await auth.social.start({ provider: 'google' });
		await auth.social.start({ provider: 'google' });

		const [first, second] = google.asked;
		expect(first?.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(first?.state).not.toBe(first?.nonce);
		expect(first?.state).not.toBe(second?.state);
		expect(first?.codeVerifier).not.toBe(second?.codeVerifier);
	});

	it('keeps the flow cookie HttpOnly and Lax whatever the session cookie is', async () => {
		const google = fakeProvider('google');
		const auth = janus({
			user: z.object({ email: z.email() }),
			store: createMemoryStores(),
			hasher,
			cookie: { sameSite: 'strict', path: '/auth', domain: 'example.test' },
			social: { providers: { google: google.provider } },
		});

		const { setCookie } = await auth.social.start({ provider: 'google' });

		expect(setCookie).toContain('SameSite=Lax');
		expect(setCookie).toContain('Path=/auth');
		expect(setCookie).toContain('Domain=example.test');
		expect(setCookie).toContain('Secure');
		expect(auth.social.cookie.name).toBe('janus-social-flow');
		expect(setCookie).toStartWith('janus-social-flow=');
		expect(auth.social.cookie.clear()).toContain('Max-Age=0');
	});

	it('refuses a provider the type does not configure', async () => {
		const { auth } = social();

		const error = await rejection(
			// @ts-expect-error not a provider of this instance
			auth.social.start({ provider: 'facebook' }),
		);

		expect(error).toMatchObject({
			code: 'SOCIAL_PROVIDER_UNKNOWN',
			provider: 'facebook',
		});
	});

	it('does not echo a provider name that could not be one', async () => {
		const { auth } = social();

		const error = await rejection(
			// @ts-expect-error not a provider of this instance
			auth.social.start({ provider: '<script>' }),
		);

		expect(error).toMatchObject({ code: 'SOCIAL_PROVIDER_UNKNOWN' });
		expect((error as { provider?: string }).provider).toBeUndefined();
	});

	it.each([
		'https://evil.test/',
		'//evil.test',
		'/\\evil.test',
		'evil',
		'',
		'/a\nb',
		'/a\\b',
		'/a\u0085b',
		'/a\u0000b',
		'/\uff0fevil.test',
		'/caf\u00e9',
		'/a b\u007f',
		'/.//evil.test',
		'/a/..//evil.test',
		'/../x',
		'/a/./b',
		'/a//b',
	])('refuses the returnTo %j', async (returnTo) => {
		const { auth, google } = social();

		expect(
			await rejection(auth.social.start({ provider: 'google', returnTo })),
		).toMatchObject({ code: 'RETURN_TO_INVALID' });
		expect(google.asked).toHaveLength(0);
	});

	it('exports the check it applies', () => {
		expect(isReturnTo('/billing/')).toBe(true);
		expect(isReturnTo('/a?x=//y#/.//z')).toBe(true);
		for (const bad of ['/.//evil.test', '//x', '/a/..', 'x', null, 3]) {
			expect(isReturnTo(bad)).toBe(false);
		}
	});

	it('accepts a path of the site, query and fragment included', async () => {
		const { auth } = social();

		const start = await auth.social.start({
			provider: 'google',
			returnTo: '/patients/7?tab=files#top',
		});

		expect(start.flow).toContain('.');
	});

	it('answers PROVIDER_ERROR, with the cause, when the provider cannot be reached, and issues nothing', async () => {
		const { auth, google, store } = social();
		google.unreachable();

		const error = await rejection(auth.social.start({ provider: 'google' }));

		expect(error).toMatchObject({
			code: 'PROVIDER_ERROR',
			provider: 'google',
			reason: 'refused',
		});
		expect((error as Error).cause).toBeInstanceOf(Error);
		expect(
			await store.tokens.countAttempt('0'.repeat(64), 'socialFlow'),
		).toBeNull();
	});

	it('needs a type only when several user types configure social', async () => {
		const google = fakeProvider('google');
		const github = fakeProvider('github');
		const auth = janus({
			users: {
				patient: {
					schema: z.object({ email: z.email() }),
					social: { providers: { google: google.provider } },
				},
				staff: {
					schema: z.object({ email: z.email() }),
					social: { providers: { github: github.provider } },
				},
			},
			store: createMemoryStores(),
			clock: fixedClock(0),
		});

		// @ts-expect-error two types configure social: say which
		const unnamed = auth.social.start({ provider: 'google' });
		expect(await rejection(unnamed)).toBeInstanceOf(TypeError);
		expect(
			(await auth.social.start({ type: 'staff', provider: 'github' })).url,
		).toStartWith('https://github.test/');
		expect(github.asked).toHaveLength(1);
	});

	it('names the flow cookie plainly when the session cookie has a path or is not secure', async () => {
		const google = fakeProvider('google');
		for (const cookie of [{ path: '/auth' }, { secure: false }] as const) {
			const auth = janus({
				user: z.object({ email: z.email() }),
				store: createMemoryStores(),
				hasher,
				cookie,
				social: { providers: { google: google.provider } },
			});

			expect(auth.social.cookie.name).toBe('janus-social-flow');
		}
	});
});
