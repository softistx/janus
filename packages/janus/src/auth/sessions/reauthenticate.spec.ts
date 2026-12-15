import { describe, expect, it } from 'bun:test';
import { ada, bearer, clinic, password, setup } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { mintId } from '../../ids/id';

describe('auth.sessions.reauthenticate', () => {
	it('stamps the session and merges the amr, as a step-up does', async () => {
		const { auth, clock } = setup();
		const { user, token, session } = await auth.signUp({ ...ada, password });
		clock.advance(600_000);

		const done = await auth.sessions.reauthenticate(user, session.id, {
			amr: ['otp', 'mfa', 'pwd'],
		});

		expect(done).toBe(true);
		const current = await auth.authenticate(bearer(token));
		expect(current?.session.amr).toEqual(['pwd', 'otp', 'mfa']);
		expect(current?.session.authenticatedAt).toEqual(clock.now());
	});

	it('takes the instant of a proof made elsewhere, never going back in time', async () => {
		const { auth, clock } = setup();
		const { user, token, session } = await auth.signUp({ ...ada, password });
		clock.advance(600_000);
		const at = new Date(clock.now().getTime() - 60_000);

		expect(await auth.sessions.reauthenticate(user, session.id, { at })).toBe(
			true,
		);
		expect(
			(await auth.authenticate(bearer(token)))?.session.authenticatedAt,
		).toEqual(at);

		const older = new Date(at.getTime() - 120_000);
		await auth.sessions.reauthenticate(user, session.id, { at: older });
		expect(
			(await auth.authenticate(bearer(token)))?.session.authenticatedAt,
		).toEqual(at);
	});

	it('answers false for a session that is not the user’s, revoked or unknown', async () => {
		const { auth } = setup();
		const first = await auth.signUp({ ...ada, password });
		const other = await auth.signUp({
			email: 'grace@example.test',
			name: 'Grace',
			password,
		});

		expect(
			await auth.sessions.reauthenticate(first.user, other.session.id, {}),
		).toBe(false);
		expect(
			await auth.sessions.reauthenticate(first.user, mintId(Date.now()), {}),
		).toBe(false);
		await auth.sessions.revoke(first.user, first.session.id);
		expect(
			await auth.sessions.reauthenticate(first.user, first.session.id, {}),
		).toBe(false);
	});

	it('refuses an amr or an instant that is invalid, or in the future', async () => {
		const { auth, clock } = setup();
		const { user, session } = await auth.signUp({ ...ada, password });
		const now = clock.now().getTime();

		for (const options of [
			{ amr: ['nope'] },
			{ amr: 'pwd' as unknown as string[] },
			{ amr: ['pwd', 'pwd'] },
			{ amr: [''] },
			{ amr: null as unknown as string[] },
			{ at: Date.now() as unknown as Date },
			{ at: new Date(now + 1_000) },
			{ at: new Date(Number.NaN) },
			{ nothing: true } as unknown as { amr: string[] },
		]) {
			expect(
				await rejection(
					auth.sessions.reauthenticate(user, session.id, options),
				),
			).toBeInstanceOf(TypeError);
		}
	});

	it('works per user type', async () => {
		const { auth } = clinic();
		const staff = await auth.staff.create({
			username: 'ada',
			service: 'cardiology',
		});
		const signed = await auth.staff.signInProven(staff.id);
		if (signed.status !== 'signedIn') throw new Error('expected a session');

		expect(
			await auth.sessions.reauthenticate(staff, signed.session.id, {
				amr: ['pwd'],
			}),
		).toBe(true);
	});
	it('answers false for an expired session', async () => {
		const { auth, clock } = setup();
		const { user, session } = await auth.signUp({ ...ada, password });
		clock.advance(400 * 24 * 3_600_000);

		expect(
			await auth.sessions.reauthenticate(user, session.id, { amr: ['otp'] }),
		).toBe(false);
	});

	it('only grows the amr and never lowers authenticatedAt', async () => {
		const { auth, clock, store } = setup();
		const { user, token, session } = await auth.signUp({ ...ada, password });
		clock.advance(600_000);
		await auth.sessions.reauthenticate(user, session.id, { amr: ['otp'] });
		const stamped = clock.now();

		await auth.sessions.reauthenticate(user, session.id, { amr: ['hwk'] });
		await auth.sessions.reauthenticate(user, session.id, {
			at: new Date(stamped.getTime() - 300_000),
		});
		await auth.sessions.reauthenticate(user, session.id, {});

		const current = await auth.authenticate(bearer(token));
		expect(current?.session.amr).toEqual(['pwd', 'otp', 'hwk']);
		expect(current?.session.authenticatedAt).toEqual(stamped);
		expect(store).toBeDefined();
	});

	it('does not extend the session’s lifetime', async () => {
		const { auth, clock, store } = setup();
		const { user, session } = await auth.signUp({ ...ada, password });
		const before = (
			await store.sessions.listUserSessions?.(user.id, clock.now())
		)?.find((one) => one.id === session.id);
		clock.advance(3_600_000);

		await auth.sessions.reauthenticate(user, session.id, {
			amr: ['otp', 'mfa'],
		});

		const after = (
			await store.sessions.listUserSessions?.(user.id, clock.now())
		)?.find((one) => one.id === session.id);
		expect(before).toBeDefined();
		expect(after?.expiresAt).toEqual(before?.expiresAt);
		expect(after?.createdAt).toEqual(before?.createdAt);
	});

	it('keeps every amr when calls race on one session', async () => {
		const { auth, clock } = setup();
		const { user, token, session } = await auth.signUp({ ...ada, password });
		clock.advance(60_000);

		const methods = ['otp', 'hwk', 'sms', 'face', 'fpt', 'pin'];
		const done = await Promise.all(
			methods.map((method) =>
				auth.sessions.reauthenticate(user, session.id, { amr: [method] }),
			),
		);

		expect(done.every(Boolean)).toBe(true);
		const current = await auth.authenticate(bearer(token));
		expect([...(current?.session.amr ?? [])].sort()).toEqual(
			['pwd', ...methods].sort(),
		);
	});

	it('never touches another user’s session, whatever the amr', async () => {
		const { auth } = setup();
		const first = await auth.signUp({ ...ada, password });
		const other = await auth.signUp({
			email: 'grace@example.test',
			name: 'Grace',
			password,
		});

		expect(
			await auth.sessions.reauthenticate(other.user, first.session.id, {
				amr: ['mfa'],
			}),
		).toBe(false);
		expect((await auth.authenticate(bearer(first.token)))?.session.amr).toEqual(
			['pwd'],
		);
	});
});
