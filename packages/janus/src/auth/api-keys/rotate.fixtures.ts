/** What the `rotateOwned` specs share: a service key held by one owner, and its helpers. Specs only. */

import { ada, password } from '../../../test/auth';
import {
	MINUTE,
	type setup,
	setupService,
	signedIn as signedInUser,
} from './api-keys.fixtures';

export const owner = { type: 'account', id: 'a1' };
export const scopes = ['mail:send'];
export const HOUR = 60 * MINUTE;

export const signedIn = (context: ReturnType<typeof setupService>) =>
	signedInUser(context as unknown as ReturnType<typeof setup>);

export async function keyed(
	options: Parameters<typeof setupService>[0] = {},
	lifetime: '30d' | 'never' = '30d',
) {
	const context = setupService(options);
	const { current } = await signedIn(context);
	const made = await context.auth.apiKeys.createService(current, {
		name: 'k',
		owner,
		scopes,
		lifetime,
		details: { a: 1 },
	});
	return { ...context, current, made };
}

export type Keyed = Awaited<ReturnType<typeof keyed>>;

export const authenticate = (context: Keyed, token: string) =>
	context.auth.authenticate(
		{ authorization: `Bearer ${token}` },
		{ apiKey: true, service: true },
	);

/** A new session after the clock moved: the first one is no longer fresh. */
export async function again(context: Keyed) {
	const signed = await context.auth.signIn({ email: ada.email, password });
	const current = await context.auth.authenticate({
		authorization: `Bearer ${signed.token}`,
	});
	if (current === null) throw new Error('expected a session');
	return current;
}
