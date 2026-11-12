import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { fakeVerifier } from '../../../test/passkeys';
import { key } from '../../../test/second-factor';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const passkeys = {
	rpId: 'example.test',
	rpName: 'Clinic',
	origins: ['https://app.example.test'],
	verifier: fakeVerifier().verifier,
} as const;

describe('passkeys in the instance type', () => {
	it('exposes passkeys for a passwordless type with first-factor passkeys', () => {
		const auth = janus({
			user: z.object({ email: z.email() }),
			store: createMemoryStores(),
			// The configuration still demands a second-factor block.
			secondFactor: { issuer: 'Clinic', keys: [{ id: 'k', key: key(1) }] },
			passkeys: { ...passkeys, firstFactor: true },
		});
		// These lines fail to typecheck when the surface is hidden.
		const flows = [
			auth.passkeys.signInOptions,
			auth.passkeys.signIn,
			auth.passkeys.registrationOptions,
			auth.passkeys.register,
			auth.passkeys.list,
			auth.passkeys.remove,
		];
		expect(flows).toHaveLength(6);
	});

	it('has no auth.passkeys on a passwordless type without firstFactor', () => {
		const auth = janus({
			user: z.object({ email: z.email() }),
			store: createMemoryStores(),
			secondFactor: { issuer: 'Clinic', keys: [{ id: 'k', key: key(1) }] },
			passkeys,
		});
		// The property exists at run time; only the type hides it.
		// @ts-expect-error a passkey beside a TOTP needs a password login to be typed
		const hidden = auth.passkeys;
		expect(hidden).toBeDefined();
	});
});
