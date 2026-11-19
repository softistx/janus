/**
 * Providers resolved at request time, for the specs of `social.resolveProvider`:
 * an instance whose only provider named in its configuration is `google`, and
 * a table of connections the resolver reads, that a spec may empty between
 * `start` and `complete`. No case lives here.
 */

import type { SocialProvider } from '../src/auth/config';
import { janus } from '../src/auth/janus';
import { createMemoryStores } from '../src/auth/port/memory';
import { fixedClock } from '../src/time/clock';
import { hasher, person } from './auth';
import { fakeProvider } from './social';

export function resolved(
	options: {
		/** Replaces the resolver's lookup, to make it throw or answer something odd. */
		lookup?: (name: string) => Promise<SocialProvider | null>;
	} = {},
) {
	const google = fakeProvider('google');
	const acme = fakeProvider('acme');
	const connections = new Map<string, SocialProvider>([
		['acme', acme.provider],
	]);
	const asked: string[] = [];
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher,
		clock: fixedClock(Date.UTC(2026, 10, 4)),
		social: {
			providers: { google: google.provider },
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
			async resolveProvider(name) {
				asked.push(name);
				return options.lookup === undefined
					? (connections.get(name) ?? null)
					: options.lookup(name);
			},
		},
	});
	return { auth, google, acme, connections, asked };
}
