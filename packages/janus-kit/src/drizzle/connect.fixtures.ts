import { scryptHasher } from '@softistx/janus';
import { z } from 'zod';

// What the connect.*.spec.ts files share: the user schema, a fast hasher,
// and a new sign-up each time.

export const user = z.object({ email: z.email() });
export const hasher = scryptHasher({ cost: 10 });

/**
 * The timeout each connect.*.spec.ts sets with `setDefaultTimeout`. A test
 * boots a PGlite (PostgreSQL in WebAssembly) and hashes with scrypt: under
 * a second on an idle laptop, about 2 s on a CI runner, past bun's 5 s
 * default on a loaded one (nightly run 43048552198, #549), and a test that
 * times out leaves its kit open for the next ones to fail on. Set in code:
 * Bun 1.4 reads no `[test] timeout` from bunfig.toml.
 */
export const SPEC_TIMEOUT_MS = 60_000;

let signUps = 0;
export const credentials = () => {
	signUps += 1;
	return { email: `ada${signUps}@example.test`, password: 'correct horse' };
};
