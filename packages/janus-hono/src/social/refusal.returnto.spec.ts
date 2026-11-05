import { describe, expect, it } from 'bun:test';
import { isReturnTo } from '@softistx/janus';
import { Hono } from 'hono';
import {
	adaIdentity,
	callbackFor,
	cookieHeader,
	jar,
	setup,
} from '../../test/social';
import { withSocialError } from './redirect';
import { socialRoutes } from './routes';

describe('socialRoutes(): the returnTo backstop', () => {
	it('never redirects to something that is not a local path', () => {
		for (const bad of [
			'//evil.test',
			'/\\evil.test',
			'https://evil.test',
			'evil',
			'/.//evil.test',
			'/a/..//evil.test',
			'/..//evil.test',
			'/a//b',
			'',
			'/a\nb',
			'/⁄evil',
			`/${'a'.repeat(2048)}`,
		]) {
			expect(isReturnTo(bad)).toBe(false);
		}
		expect(isReturnTo('/billing?plan=pro#top')).toBe(true);
		expect(isReturnTo('/billing/')).toBe(true);
		expect(isReturnTo('/')).toBe(true);
	});

	it('falls back to the default when a completed result carries a bad returnTo', async () => {
		const { auth, idp } = setup();
		const real = auth.social.complete.bind(auth.social);
		const tampered = {
			...auth,
			social: {
				...auth.social,
				complete: async (...args: Parameters<typeof real>) => ({
					...(await real(...args)),
					returnTo: '//evil.test',
				}),
			},
		};
		const app = new Hono().route(
			'/s',
			socialRoutes(tampered, { onSecondFactor: (c) => c.text('2fa') }),
		);
		idp.answer('c1', adaIdentity);
		const start = await app.request('/s/idp?returnTo=/billing');
		const callback = await app.request(
			callbackFor(start.headers.get('location') ?? '', 'c1').replace(
				'/auth/social',
				'/s',
			),
			{ headers: { cookie: cookieHeader(jar(start)) } },
		);
		expect(callback.headers.get('location')).toBe('/');
	});

	it('falls back to the default when a refusal carries a bad returnTo', async () => {
		const { auth, idp } = setup();
		const real = auth.social.complete.bind(auth.social);
		const tampered = {
			...auth,
			social: {
				...auth.social,
				complete: async (...args: Parameters<typeof real>) => {
					try {
						return await real(...args);
					} catch (error) {
						Object.assign(error as object, { returnTo: 'https://evil.test' });
						throw error;
					}
				},
			},
		};
		const app = new Hono().route(
			'/s',
			socialRoutes(tampered, { onSecondFactor: (c) => c.text('2fa') }),
		);
		idp.answer('c1', new Error('boom'));
		const start = await app.request('/s/idp?returnTo=/billing');
		const callback = await app.request(
			callbackFor(start.headers.get('location') ?? '', 'c1').replace(
				'/auth/social',
				'/s',
			),
			{ headers: { cookie: cookieHeader(jar(start)) } },
		);
		expect(callback.headers.get('location')).toBe(
			'/?socialError=PROVIDER_ERROR',
		);
	});

	it('refuses a dot-segment returnTo at the start, and never builds a protocol-relative Location from one', async () => {
		const { routes } = setup();
		const start = await routes.request(
			`/auth/social/idp?returnTo=${encodeURIComponent('/.//evil.test')}`,
		);
		expect(start.status).toBe(400);
		expect(withSocialError('/a?x=1#t', 'C')).toBe('/a?x=1&socialError=C#t');
		expect(withSocialError('/.//x', 'C')).toBe('/.//x?socialError=C');
	});

	it('refuses a defaultReturnTo that is not a local path', () => {
		const { auth } = setup();
		expect(() =>
			socialRoutes(auth, {
				onSecondFactor: (c) => c.text('2fa'),
				defaultReturnTo: '//evil.test',
			}),
		).toThrow(TypeError);
	});

	it('adds the code before the fragment', () => {
		expect(withSocialError('/a#x', 'CODE')).toBe('/a?socialError=CODE#x');
	});
});
