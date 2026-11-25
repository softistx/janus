import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { hashSecret } from '../secrets';
import { adaPhone, phoneApp } from './phone-code.fixtures';

describe('phoneCode.request', () => {
	it('issues a six-digit code for the holder of the number, normalised to E.164 first', async () => {
		const { auth, store, clock } = phoneApp();
		const patient = await auth.patient.create({
			email: 'ada@example.test',
			phone: '+237 6 00-00.00 01',
		});

		const issued = await auth.patient.phoneCode.request('00237 600 000 001');

		expect(issued).toMatchObject({
			phone: adaPhone,
			expiresAt: new Date(clock.now().getTime() + 10 * 60_000),
			user: { id: patient.id },
		});
		expect(issued?.code).toMatch(/^\d{6}$/);
		const token = await store.tokens.countAttempt(
			hashSecret(issued?.challenge ?? ''),
			'signInCode',
		);
		expect(token?.address).toBe(adaPhone);
		expect(token?.userId).toBe(patient.id);
		expect(token?.codeHash).not.toContain(issued?.code ?? '');
	});

	it('answers null for a number nobody of the type holds, and for an inactive user, without signUp', async () => {
		const { auth } = phoneApp();
		const patient = await auth.patient.create({
			email: 'ada@example.test',
			phone: adaPhone,
		});

		expect(await auth.patient.phoneCode.request('+237600000002')).toBeNull();
		await auth.patient.setActive(patient, false);
		expect(await auth.patient.phoneCode.request(adaPhone)).toBeNull();
	});

	it('refuses a number that is not in international form, before counting anything', async () => {
		const { auth } = phoneApp();

		for (const phone of [
			'600000001',
			'+0237600000001',
			'+2376',
			'+23760000000123456',
			'ada',
		]) {
			expect(
				await rejection(auth.member.phoneCode.request(phone)),
			).toMatchObject({ code: 'USER_INVALID' });
		}
	});

	it('keeps one code live per user, across the phone and the e-mail', async () => {
		const { auth } = phoneApp();
		await auth.patient.create({ email: 'ada@example.test', phone: adaPhone });

		const byMail = await auth.patient.signInCode.request('ada@example.test');
		const byPhone = await auth.patient.phoneCode.request(adaPhone);
		if (byMail === null || byPhone === null) throw new Error('expected codes');

		expect(
			await rejection(
				auth.patient.signInCode.confirm(byMail.challenge, byMail.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(
			(await auth.patient.phoneCode.confirm(byPhone.challenge, byPhone.code))
				.status,
		).toBe('signedIn');
	});

	it('is throttled per number, five per window, in a bucket of its own', async () => {
		const { auth } = phoneApp();
		await auth.patient.create({ email: 'ada@example.test', phone: adaPhone });

		for (let i = 0; i < 5; i++) await auth.patient.phoneCode.request(adaPhone);
		const refused = await rejection(auth.patient.phoneCode.request(adaPhone));
		expect(refused).toMatchObject({ code: 'MAIL_THROTTLED' });
		expect((refused as Error).message).toBe(
			'patient.phoneCode.request: too many codes asked for this phone number — the last one sent still works; use it, or wait for the next window',
		);
		// The e-mailed code counts on its own.
		expect(
			await auth.patient.signInCode.request('ada@example.test'),
		).not.toBeNull();
	});

	it('prepares in two steps: counted and minted first, issued once by send', async () => {
		const { auth } = phoneApp();
		await auth.patient.create({ email: 'ada@example.test', phone: adaPhone });

		const pending = await auth.patient.phoneCode.prepare(adaPhone);
		const issued = await pending.send();

		expect(issued?.challenge).toBe(pending.challenge);
		expect(await rejection(pending.send())).toBeInstanceOf(TypeError);
	});
});
