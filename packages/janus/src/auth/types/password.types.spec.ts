import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import {
	createMemoryStores,
	janus,
	type PasswordApi,
	type ResetPasswordApi,
	scryptHasher,
	type User,
} from '../../index';

/**
 * Compile-only: the lines below fail `bun check` when `PasswordApi` or
 * `ResetPasswordApi` stop being exported from the package root, or stop
 * describing the instance's own `signIn` and `resetPassword`.
 */
describe('the password operation types are exported from the package root', () => {
	it('names the shape of signIn and resetPassword without a cast', () => {
		const schema = z.object({ email: z.email() });
		const auth = janus({
			user: schema,
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher: scryptHasher(),
		});
		type Person = User<'user', { email: string }>;

		// A port typed with the exported names accepts the instance as is.
		const password: PasswordApi<Person, { email: string }, 'email'> = auth;
		const reset: ResetPasswordApi<Person> = auth;
		function signInPort(api: PasswordApi<Person, { email: string }, 'email'>) {
			return api.signIn;
		}

		// A port typed with another login field is refused.
		// @ts-expect-error the instance's login is 'email', not 'username'
		const wrong: PasswordApi<Person, { email: string }, 'username'> = auth;
		void wrong;

		expect(signInPort(password)).toBe(auth.signIn);
		expect(reset.resetPassword).toBe(auth.resetPassword);
	});
});
