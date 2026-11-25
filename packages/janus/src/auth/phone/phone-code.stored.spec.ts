import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaPhone, phoneApp } from './phone-code.fixtures';

describe('a phone number as the user holds it', () => {
	it('is stored in E.164 by create, as it is looked up', async () => {
		const { auth, store } = phoneApp();
		const member = await auth.member.create({ phone: '+237 6 00-00.00 01' });

		expect(member.phone).toBe(adaPhone);
		expect((await store.users.findUser(member.id))?.fields['phone']).toBe(
			adaPhone,
		);
	});

	it('is stored in E.164 by update, and the same number written otherwise is no change', async () => {
		const { auth } = phoneApp();
		const member = await auth.member.create({ phone: adaPhone });
		const issued = await auth.member.phoneCode.request(adaPhone);
		if (issued === null) throw new Error('expected a code');
		const proved = await auth.member.phoneCode.confirm(
			issued.challenge,
			issued.code,
		);
		expect(proved.user.phoneVerified).toBe(true);

		const same = await auth.member.update(member, {
			phone: '00237 600 000 001',
		});
		expect(same).toMatchObject({ phone: adaPhone, phoneVerified: true });

		const moved = await auth.member.update(member, {
			phone: '(+33) 6 12 34 56 78',
		});
		expect(moved).toMatchObject({
			phone: '+33612345678',
			phoneVerified: false,
		});
	});

	it('is refused on its field when it is in no international form', async () => {
		const { auth } = phoneApp();
		expect(
			await rejection(auth.member.create({ phone: '06 12 34 56 78' })),
		).toMatchObject({
			code: 'USER_INVALID',
			issues: [
				{
					path: ['phone'],
					message: 'is not a phone number in international form (E.164)',
				},
			],
		});
	});

	it('of an inactive user is sent no code, even with signUp', async () => {
		const { auth } = phoneApp();
		const member = await auth.member.create({ phone: adaPhone });
		await auth.member.setActive(member, false);

		expect(await auth.member.phoneCode.request(adaPhone)).toBeNull();
	});
});
