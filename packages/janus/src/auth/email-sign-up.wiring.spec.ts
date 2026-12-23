import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { janus } from './janus';
import { createMemoryStores } from './port/memory';

const schema = z.strictObject({ email: z.email() });

/** `janus()` handed what its types refuse. */
const wired = (config: object) => () =>
	janus({ store: createMemoryStores(), ...config } as never);

describe('signInCode.signUp and magicLink.signUp, at wiring', () => {
	for (const key of ['signInCode', 'magicLink'] as const) {
		it(`refuses ${key}.signUp that is neither a boolean nor a function`, () => {
			expect(wired({ user: schema, [key]: { signUp: 'yes' } })).toThrow(
				new TypeError(`janus: ${key}.signUp must be a boolean or a function`),
			);
		});

		it(`refuses ${key}.signUp on the whole instance with several types`, () => {
			expect(
				wired({ users: { member: { schema } }, [key]: { signUp: true } }),
			).toThrow(`janus: ${key}.signUp is set per user type`);
		});

		it(`refuses ${key}.live on one user type`, () => {
			expect(
				wired({ users: { member: { schema, [key]: { live: 'all' } } } }),
			).toThrow(`users.member: ${key}.live is set for the whole instance`);
		});

		it(`refuses ${key} of a user type that is no object`, () => {
			expect(wired({ users: { member: { schema, [key]: true } } })).toThrow(
				`users.member: ${key} must be an object`,
			);
		});

		it(`refuses ${key}.signUp when the login is another field`, () => {
			expect(
				wired({
					users: {
						member: {
							schema: z.strictObject({
								email: z.email(),
								username: z.string(),
							}),
							password: { login: 'username' },
							[key]: { signUp: true },
						},
					},
					hasher: { hash: async () => '', verify: async () => false },
				}),
			).toThrow(
				`users.member: ${key}.signUp needs a type whose login is its e-mail`,
			);
		});
	}

	it('refuses magicLink.enabled on one user type', () => {
		expect(
			wired({ users: { member: { schema, magicLink: { enabled: false } } } }),
		).toThrow('users.member: magicLink.enabled is set for the whole instance');
	});
});
