import { describe, expect, it } from 'bun:test';
import { bearer, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { adaPhone, phoneApp } from './phone-code.fixtures';

const ada = { email: 'ada@example.test', phone: adaPhone };

describe('phoneCode.confirm', () => {
	it('signs in and proves the phone, without proving the e-mail', async () => {
		const { auth, events } = phoneApp();
		const patient = await auth.patient.create(ada);
		expect(patient.phoneVerified).toBe(false);

		const issued = await auth.patient.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		const signedIn = await auth.patient.phoneCode.confirm(
			issued.challenge,
			issued.code,
		);

		if (signedIn.status !== 'signedIn') throw new Error('expected a session');
		expect(signedIn.user).toMatchObject({
			id: patient.id,
			phoneVerified: true,
			emailVerified: false,
		});
		expect(events.map((event) => event.type)).toContain('user.phoneVerified');
		expect((await auth.authenticate(bearer(signedIn.token)))?.user.id).toBe(
			patient.id,
		);
	});

	it('drops the password and ends the sessions on the first proof of the phone', async () => {
		const { auth } = phoneApp();
		await auth.patient.create({ ...ada, password });
		const before = await auth.patient.signIn({ email: ada.email, password });
		if (before.status !== 'signedIn') throw new Error('expected a session');

		const issued = await auth.patient.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		const signedIn = await auth.patient.phoneCode.confirm(
			issued.challenge,
			issued.code,
		);

		if (signedIn.status !== 'signedIn') throw new Error('expected a session');
		expect(signedIn.user.hasPassword).toBe(false);
		expect(await auth.authenticate(bearer(before.token))).toBeNull();
	});

	it('changes nothing for a phone already proved', async () => {
		const { auth } = phoneApp();
		await auth.patient.create({ ...ada, password });
		const first = await auth.patient.phoneCode.request(adaPhone);
		if (first === null) throw new Error('expected a code');
		await auth.patient.phoneCode.confirm(first.challenge, first.code);
		await auth.patient.setPassword(
			(await auth.patient.findByEmail(ada.email))?.id ?? '',
			password,
		);

		const second = await auth.patient.phoneCode.request(adaPhone);
		if (second === null) throw new Error('expected a code');
		const signedIn = await auth.patient.phoneCode.confirm(
			second.challenge,
			second.code,
		);
		if (signedIn.status !== 'signedIn') throw new Error('expected a session');
		expect(signedIn.user.hasPassword).toBe(true);
	});

	it('counts five attempts, and the fifth wrong code spends the challenge', async () => {
		const { auth } = phoneApp();
		await auth.patient.create(ada);
		const issued = await auth.patient.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		const wrong = issued.code === '000000' ? '111111' : '000000';

		const left: unknown[] = [];
		for (let i = 0; i < 5; i++) {
			left.push(
				(
					(await rejection(
						auth.patient.phoneCode.confirm(issued.challenge, wrong),
					)) as { attemptsLeft?: number }
				).attemptsLeft,
			);
		}
		expect(left).toEqual([4, 3, 2, 1, 0]);
		expect(
			await rejection(
				auth.patient.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('expires after ten minutes', async () => {
		const { auth, clock } = phoneApp();
		await auth.patient.create(ada);
		const issued = await auth.patient.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');

		clock.advance(10 * 60_000);
		expect(
			await rejection(
				auth.patient.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_EXPIRED' });
	});

	it('never takes the other channel’s challenge: each is TOKEN_UNKNOWN there', async () => {
		const { auth } = phoneApp();
		await auth.patient.create(ada);
		const byMail = await auth.patient.signInCode.request(ada.email);
		if (byMail === null) throw new Error('expected a code');
		expect(
			await rejection(
				auth.patient.phoneCode.confirm(byMail.challenge, byMail.code),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });

		const byPhone = await auth.patient.phoneCode.request(adaPhone);
		if (byPhone === null) throw new Error('expected a code');
		expect(
			await rejection(
				auth.patient.signInCode.confirm(byPhone.challenge, byPhone.code),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});

	it('spends a code sent to a number the user no longer holds, and a new number is unproved', async () => {
		const { auth } = phoneApp();
		const patient = await auth.patient.create(ada);
		const first = await auth.patient.phoneCode.request(adaPhone);
		if (first === null) throw new Error('expected a code');
		await auth.patient.phoneCode.confirm(first.challenge, first.code);

		const issued = await auth.patient.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		const moved = await auth.patient.update(patient, {
			phone: '+237600000009',
		});
		expect(moved.phoneVerified).toBe(false);

		expect(
			await rejection(
				auth.patient.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('spends the codes sent to a number the user moved away from, so moving back revives none', async () => {
		const { auth } = phoneApp();
		const patient = await auth.patient.create(ada);
		const issued = await auth.patient.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		await auth.patient.update(patient, { phone: '+237600000009' });
		await auth.patient.update(patient, { phone: adaPhone });

		expect(
			await rejection(
				auth.patient.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('refuses an inactive user', async () => {
		const { auth } = phoneApp();
		const patient = await auth.patient.create(ada);
		const issued = await auth.patient.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		await auth.patient.setActive(patient, false);

		expect(
			await rejection(
				auth.patient.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'USER_INACTIVE' });
	});
});

describe('phoneCode, after revokeEmailSignIns', () => {
	it("is spent with the user's sign-in codes, whose kind it shares", async () => {
		const { auth } = phoneApp();
		await auth.patient.create(ada);
		const issued = await auth.patient.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');

		await auth.patient.revokeEmailSignIns(ada.email);

		expect(
			await rejection(
				auth.patient.phoneCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});
});
