import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	changing,
	MINUTE,
	NEW_PHONE,
	OLD_PHONE,
	signedIn,
} from './change-phone.fixtures';

describe('changePhone.request', () => {
	it('issues a code for the new number in E.164, and changes nothing yet', async () => {
		const app = changing();
		const { user } = await signedIn(app, { phone: OLD_PHONE, proved: true });

		const issued = await app.auth.patient.changePhone.request(
			user,
			' +237 6 00-00.00 02 ',
		);

		expect(issued.phone).toBe(NEW_PHONE);
		expect(issued.code).toMatch(/^\d{6}$/);
		expect(issued.user.id).toBe(user.id);
		expect(issued.expiresAt.getTime() - app.clock.now().getTime()).toBe(
			10 * MINUTE,
		);
		const same = await app.auth.patient.get(user.id);
		expect(same.phone).toBe(OLD_PHONE);
		expect(same.phoneVerified).toBe(true);
	});

	it('takes a user or an id, and a user with no number yet', async () => {
		const app = changing();
		const { user } = await signedIn(app);

		const issued = await app.auth.patient.changePhone.request(
			user.id,
			NEW_PHONE,
		);

		expect(issued.phone).toBe(NEW_PHONE);
		expect(issued.user.phone).toBeUndefined();
	});

	it('refuses a number in no international form as USER_INVALID, counting nothing', async () => {
		const app = changing();
		const { user } = await signedIn(app);
		for (let i = 0; i < 7; i++) {
			expect(
				await rejection(app.auth.patient.changePhone.request(user, 'call me')),
			).toMatchObject({ code: 'USER_INVALID' });
		}
		// Nothing was counted: a good request still goes through.
		expect(
			(await app.auth.patient.changePhone.request(user, NEW_PHONE)).phone,
		).toBe(NEW_PHONE);
	});

	it('refuses the number the user already holds proved, in any writing of it', async () => {
		const app = changing();
		const { user } = await signedIn(app, { phone: OLD_PHONE, proved: true });

		for (const same of [OLD_PHONE, '00237600000001', '+237 600 000 001']) {
			expect(
				await rejection(app.auth.patient.changePhone.request(user, same)),
			).toMatchObject({ code: 'USER_INVALID' });
		}
	});

	it('accepts the number the user holds unproved: the code proves it', async () => {
		const app = changing();
		const { user } = await signedIn(app, { phone: OLD_PHONE });

		const issued = await app.auth.patient.changePhone.request(user, OLD_PHONE);

		expect(issued.phone).toBe(OLD_PHONE);
	});

	it('refuses a number the schema refuses, as USER_INVALID', async () => {
		const app = changing();
		const { user } = await signedIn(app);

		expect(
			await rejection(app.auth.patient.changePhone.request(user, '')),
		).toMatchObject({ code: 'USER_INVALID' });
	});

	it('does not tell whether somebody holds the number: LOGIN_TAKEN waits for confirm', async () => {
		const app = changing();
		const { user } = await signedIn(app);
		await app.auth.patient.create({
			email: 'grace@example.test',
			phone: NEW_PHONE,
		});

		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);

		expect(issued.phone).toBe(NEW_PHONE);
	});

	it('answers NOT_FOUND for an unknown user and USER_INACTIVE for an inactive one', async () => {
		const app = changing();
		const { user } = await signedIn(app);
		expect(
			await rejection(
				app.auth.patient.changePhone.request('nobody', NEW_PHONE),
			),
		).toMatchObject({ code: 'NOT_FOUND' });

		await app.auth.patient.setActive(user, false);
		expect(
			await rejection(app.auth.patient.changePhone.request(user, NEW_PHONE)),
		).toMatchObject({ code: 'USER_INACTIVE' });
	});

	it('is a TypeError on a type with no phone, before any user is read', async () => {
		const app = changing();
		const { changePhone } = app.auth.guest as unknown as {
			changePhone: {
				request(user: string, phone: string): Promise<unknown>;
			};
		};

		expect(
			await rejection(changePhone.request('nobody', NEW_PHONE)),
		).toBeInstanceOf(TypeError);
	});

	it('spends the user’s earlier challenges: only the last one works', async () => {
		const app = changing();
		const { user, request } = await signedIn(app);
		const first = await app.auth.patient.changePhone.request(user, NEW_PHONE);
		const second = await app.auth.patient.changePhone.request(user, NEW_PHONE);

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					first.challenge,
					first.code,
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(
			(
				await app.auth.patient.changePhone.confirm(
					request,
					second.challenge,
					second.code,
				)
			).phone,
		).toBe(NEW_PHONE);
	});
});

describe('changePhone.request, throttled', () => {
	it('counts per user: the sixth request in the window is MAIL_THROTTLED, issuing nothing', async () => {
		const app = changing();
		const { user } = await signedIn(app);
		for (let i = 0; i < 5; i++) {
			await app.auth.patient.changePhone.request(user, NEW_PHONE);
		}

		expect(
			await rejection(app.auth.patient.changePhone.request(user, NEW_PHONE)),
		).toMatchObject({ code: 'MAIL_THROTTLED' });
	});

	it('shares the number’s bucket with phoneCode.request, whoever asks', async () => {
		const app = changing();
		const { user } = await signedIn(app);
		for (let i = 0; i < 5; i++) {
			await app.auth.patient.phoneCode.request(NEW_PHONE);
		}

		expect(
			await rejection(app.auth.patient.changePhone.request(user, NEW_PHONE)),
		).toMatchObject({ code: 'MAIL_THROTTLED' });
		// Another number is unharmed, and the user's own count is untouched.
		expect(
			(await app.auth.patient.changePhone.request(user, OLD_PHONE)).phone,
		).toBe(OLD_PHONE);
	});

	it('does not shut the e-mailed step-up: each flow counts on its own', async () => {
		const app = changing();
		const { user } = await signedIn(app);
		for (let i = 0; i < 5; i++) {
			await app.auth.patient.changePhone.request(user, NEW_PHONE);
		}

		expect((await app.auth.patient.stepUp.request(user)).via).toBe('email');
	});
});
