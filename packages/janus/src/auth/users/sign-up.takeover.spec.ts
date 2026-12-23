import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { bearer, hasher, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

const email = 'victim@example.test';

/** A store whose first session write waits until the spec lets it go. */
function heldSession() {
	const base = createMemoryStores();
	const reached = Promise.withResolvers<void>();
	const release = Promise.withResolvers<void>();
	const tokens: string[] = [];
	let hold = true;
	const store: JanusStores = {
		...base,
		sessions: {
			...base.sessions,
			insertSession: async (record) => {
				if (hold) {
					hold = false;
					reached.resolve();
					await release.promise;
					tokens.push(record.tokenHash);
				}
				return base.sessions.insertSession(record);
			},
		},
	};
	return { store, reached: reached.promise, release: release.resolve, tokens };
}

describe('password signUp with an address that is not its caller’s', () => {
	it('opens no session once the holder proved the address before it was written', async () => {
		const { store, reached, release, tokens } = heldSession();
		const auth = janus({
			user: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
			signInCode: {},
			store,
			hasher,
		});

		const squatter = rejection(auth.signUp({ email, password }));
		await reached;
		const issued = await auth.signInCode.request(email);
		if (issued === null) throw new Error('expected a code');
		const owner = await auth.signInCode.confirm(issued.challenge, issued.code);
		release();

		expect(await squatter).toMatchObject({ code: 'LOGIN_TAKEN' });
		if (owner.status !== 'signedIn') throw new Error('expected a session');
		const [first] = await Promise.all(
			tokens.map((hash) => store.sessions.findSessionByTokenHash(hash)),
		);
		expect(first?.revokedAt).not.toBeNull();
		expect(await auth.authenticate(bearer(owner.token))).not.toBeNull();
	});

	it('still signs in when the application marks the e-mail verified on user.created', async () => {
		const auth = janus({
			user: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
			signInCode: {},
			store: createMemoryStores(),
			hasher,
			events: async (event) => {
				if (event.type !== 'user.created') return;
				const user = await auth.findUser(event.userId);
				if (user !== null) await auth.setEmailVerified(user, true);
			},
		});

		const signedUp = await auth.signUp({ email, password });

		expect(signedUp.status).toBe('signedIn');
	});
});
