import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { bearer, hasher } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { StoreConflict } from '../../errors/janus-error';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { adaPhone, phoneApp } from './phone-code.fixtures';

describe('phoneCode with signUp', () => {
	it('issues a code for a number nobody holds, and creates its user on the first confirm', async () => {
		const { auth, events } = phoneApp();

		const issued = await auth.member.phoneCode.request('+237 600 000 001');
		if (issued === null) throw new Error('expected a code');
		expect(issued.user).toBeNull();
		expect(issued.phone).toBe(adaPhone);
		expect(events).toEqual([]);

		const signedIn = await auth.member.phoneCode.confirm(
			issued.challenge,
			issued.code,
		);

		expect(signedIn.user).toMatchObject({
			type: 'member',
			phone: adaPhone,
			phoneVerified: true,
			hasPassword: false,
		});
		expect(events.map((event) => event.type)).toEqual(['user.created']);
		expect((await auth.authenticate(bearer(signedIn.token)))?.user.id).toBe(
			signedIn.user.id,
		);
	});

	it('signs the same user in on the next code', async () => {
		const { auth } = phoneApp();
		const first = await auth.member.phoneCode.request(adaPhone);
		if (first === null) throw new Error('expected a code');
		const created = await auth.member.phoneCode.confirm(
			first.challenge,
			first.code,
		);

		const second = await auth.member.phoneCode.request(adaPhone);
		if (second === null) throw new Error('expected a code');
		expect(second.user?.id).toBe(created.user.id);
		const again = await auth.member.phoneCode.confirm(
			second.challenge,
			second.code,
		);
		expect(again.user.id).toBe(created.user.id);
	});

	it('keeps one sign-up code live per number', async () => {
		const { auth } = phoneApp();
		const first = await auth.member.phoneCode.request(adaPhone);
		const second = await auth.member.phoneCode.request(adaPhone);
		if (first === null || second === null) throw new Error('expected codes');

		expect(
			await rejection(
				auth.member.phoneCode.confirm(first.challenge, first.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(
			(await auth.member.phoneCode.confirm(second.challenge, second.code)).user
				.phone,
		).toBe(adaPhone);
	});

	it('signs in whoever holds the number by the time the code is confirmed', async () => {
		const { auth } = phoneApp();
		const issued = await auth.member.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		const meanwhile = await auth.member.create({
			phone: adaPhone,
			name: 'Ada',
		});

		const signedIn = await auth.member.phoneCode.confirm(
			issued.challenge,
			issued.code,
		);
		expect(signedIn.user).toMatchObject({
			id: meanwhile.id,
			phoneVerified: true,
		});
	});

	it('refuses with USER_INVALID when the schema needs more than the phone', async () => {
		const auth = janus({
			users: {
				member: {
					schema: z.object({ phone: z.string(), name: z.string() }),
					// @ts-expect-error — the schema needs a name the phone alone cannot give
					phone: { field: 'phone', signUp: true },
				},
			},
			store: createMemoryStores(),
			hasher,
			clock: fixedClock(Date.UTC(2026, 10, 25)),
		});
		const issued = await auth.member.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');

		expect(
			await rejection(
				auth.member.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'USER_INVALID' });
	});

	it('creates nobody from the code of a user deleted since: TOKEN_UNKNOWN', async () => {
		const { auth, store } = phoneApp();
		const member = await auth.member.create({ phone: adaPhone });
		const issued = await auth.member.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		await auth.member.delete(member);

		expect(
			await rejection(
				auth.member.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect(await store.users.findUserByLogin('member', adaPhone)).toBeNull();
	});

	it('answers LOGIN_TAKEN when the sign-up loses its login and nobody holds the number after', async () => {
		const store = createMemoryStores();
		const { auth } = phoneApp({
			store: {
				...store,
				users: {
					...store.users,
					insertUser: async () => {
						throw new StoreConflict('login', 'insertUser: the login is taken', {
							userType: 'member',
						});
					},
				},
			},
		});
		const issued = await auth.member.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');

		expect(
			await rejection(
				auth.member.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'LOGIN_TAKEN' });
	});

	it('answers null without signUp for a number nobody holds', async () => {
		const { auth } = phoneApp();
		expect(await auth.patient.phoneCode.request(adaPhone)).toBeNull();
	});
});
