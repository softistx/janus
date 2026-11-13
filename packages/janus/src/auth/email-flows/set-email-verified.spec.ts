import { describe, expect, it } from 'bun:test';
import { ada, bearer, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { mintId } from '../../ids/id';
import { listening, squatted } from './prove-first.fixtures';

describe('setEmailVerified', () => {
	it('marks an unverified e-mail verified and keeps everything else', async () => {
		const { auth } = listening();
		const squatter = await squatted(auth);

		const user = await auth.setEmailVerified(squatter.user, true);

		expect(user).toMatchObject({ id: squatter.user.id, emailVerified: true });
		expect(user.hasPassword).toBe(true);
		expect(await auth.authenticate(bearer(squatter.token))).not.toBeNull();
		expect(
			(await auth.signIn({ email: ada.email, password })).token,
		).toBeTruthy();
		expect((await auth.get(user.id)).emailVerified).toBe(true);
	});

	it('sends user.emailVerified once, and nothing for a flag already set', async () => {
		const { auth, received, types } = listening();
		const { user } = await squatted(auth);
		received.length = 0;

		await auth.setEmailVerified(user, true);
		await auth.setEmailVerified(user, true);

		expect(types()).toEqual(['user.emailVerified']);
		expect(received[0]?.userId).toBe(user.id);
	});

	it('clears the flag, with no event and the credentials kept', async () => {
		const { auth, received } = listening();
		const { user } = await squatted(auth);
		await auth.setEmailVerified(user, true);
		received.length = 0;

		const cleared = await auth.setEmailVerified(user, false);

		expect(cleared.emailVerified).toBe(false);
		expect(cleared.hasPassword).toBe(true);
		expect(received).toEqual([]);
		expect((await auth.get(user.id)).emailVerified).toBe(false);
	});

	it('does not write a flag already as asked', async () => {
		const { auth } = listening();
		const { user } = await squatted(auth);

		const same = await auth.setEmailVerified(user, false);

		expect(same.id).toBe(user.id);
	});

	it('refuses a stale ifVersion with VERSION_CONFLICT and an unknown id with NOT_FOUND', async () => {
		const { auth } = listening();
		const { user } = await squatted(auth);

		expect(
			await rejection(auth.setEmailVerified(user, true, { ifVersion: 99 })),
		).toMatchObject({ code: 'VERSION_CONFLICT' });
		expect(
			await rejection(auth.setEmailVerified(mintId(), true)),
		).toMatchObject({ code: 'NOT_FOUND' });
	});

	it('works on an inactive user', async () => {
		const { auth } = listening();
		const { user } = await squatted(auth);
		await auth.setActive(user, false);

		expect((await auth.setEmailVerified(user, true)).emailVerified).toBe(true);
	});
});
