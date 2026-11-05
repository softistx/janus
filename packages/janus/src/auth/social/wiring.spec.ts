import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { fakeProvider } from '../../../test/social';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const schema = z.object({ email: z.email(), name: z.string() });
const idp = fakeProvider('google').provider;

/** `janus()` with `social`, loosened so a JavaScript caller's mistakes can be made. */
const wire = (social: unknown, extra: Record<string, unknown> = {}) =>
	janus({
		user: schema,
		store: createMemoryStores(),
		hasher,
		social,
		...extra,
	} as never) as unknown as ReturnType<
		typeof janus<{
			user: typeof schema;
			store: ReturnType<typeof createMemoryStores>;
			social: { providers: { google: typeof idp } };
		}>
	>;

describe('janus({ social }) refuses at wiring, with a TypeError', () => {
	it('a type with social and no socialLinks slot, naming the type', () => {
		const { socialLinks: _, ...store } = createMemoryStores();

		expect(() =>
			janus({
				users: {
					patient: { schema, social: { providers: { google: idp } } },
				},
				store,
			}),
		).toThrow(
			/user type "patient" configures social and store\.socialLinks is missing/,
		);
	});

	it('accepts an instance without social on stores without the slot', () => {
		const { socialLinks: _, ...store } = createMemoryStores();

		expect(() => janus({ user: schema, store })).not.toThrow();
		expect('social' in janus({ user: schema, store })).toBe(false);
	});

	it.each([
		['no providers', { providers: {} }, /at least one provider/],
		[
			'a bad name',
			{ providers: Object.fromEntries([['Google', idp]]) },
			/lowercase letters/,
		],
		['a name too long', { providers: { ['a'.repeat(33)]: idp } }, /at most 32/],
		['a non-provider', { providers: { google: {} } }, /must be a provider/],
		[
			'a bad signUp',
			{ providers: { google: idp }, signUp: 'yes' },
			/signUp must be a function/,
		],
		[
			'a bad freshWithin',
			{ providers: { google: idp }, freshWithin: 'soon' },
			/social\.freshWithin/,
		],
	])('%s', (_name, social, message) => {
		expect(() => wire(social)).toThrow(message);
	});

	it('a signUp on a type whose login is not its e-mail', () => {
		expect(() =>
			janus({
				user: z.object({ email: z.email(), username: z.string() }),
				password: { login: 'username' },
				store: createMemoryStores(),
				hasher,
				// @ts-expect-error signUp needs a type whose login is its e-mail
				social: { providers: { google: idp }, signUp: () => ({}) },
			}),
		).toThrow(/needs a type whose login is its e-mail/);
	});

	it('a user type named social', () => {
		expect(() =>
			janus({
				users: {
					// @ts-expect-error reserved
					social: { schema },
				},
				store: createMemoryStores(),
			}),
		).toThrow(/cannot name a user type/);
	});

	it('a tokens.socialFlow that is not a duration', () => {
		expect(() =>
			wire({ providers: { google: idp } }, { tokens: { socialFlow: 'soon' } }),
		).toThrow(/tokens\.socialFlow/);
	});
});

describe('auth.social', () => {
	it('is there when a type configures social, and only then', () => {
		const withSocial = wire({ providers: { google: idp } });
		const without = janus({ user: schema, store: createMemoryStores() });

		expect(typeof withSocial.social.start).toBe('function');
		expect('social' in without).toBe(false);
	});

	it('honours tokens.socialFlow', async () => {
		const auth = wire(
			{ providers: { google: idp } },
			{ tokens: { socialFlow: '2m' } },
		);

		const start = await auth.social.start({ provider: 'google' });

		expect(start.expiresAt.getTime() - Date.now()).toBeLessThan(121_000);
		expect(start.expiresAt.getTime() - Date.now()).toBeGreaterThan(100_000);
	});
});
