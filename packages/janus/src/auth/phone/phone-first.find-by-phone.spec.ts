import { describe, expect, it } from 'bun:test';
import { PHONE, phoneFirst, signedUp } from './phone-first.fixtures';

describe('findByPhone', () => {
	it('finds the holder of a number, written in any form E.164 reads', async () => {
		const app = phoneFirst();
		const session = await signedUp(app);

		expect((await app.auth.member.findByPhone(PHONE))?.id).toBe(
			session.user.id,
		);
		expect((await app.auth.member.findByPhone('+237 600 000 001'))?.id).toBe(
			session.user.id,
		);
		expect((await app.auth.member.findByPhone('00237600000001'))?.id).toBe(
			session.user.id,
		);
	});

	it('answers null for nobody, and for what is no number', async () => {
		const app = phoneFirst();
		await signedUp(app);

		expect(await app.auth.member.findByPhone('+237600000002')).toBeNull();
		expect(await app.auth.member.findByPhone('0600000001')).toBeNull();
		expect(await app.auth.member.findByPhone('')).toBeNull();
		expect(await app.auth.member.findByPhone(42 as never)).toBeNull();
	});

	it('spends no code and issues none', async () => {
		const app = phoneFirst();
		await signedUp(app);
		const issued = await app.auth.member.phoneCode.request(PHONE);
		if (issued === null) throw new Error('expected a code');

		await app.auth.member.findByPhone(PHONE);
		await app.auth.member.findByPhone('+237600000002');

		const signedIn = await app.auth.member.phoneCode.confirm(
			issued.challenge,
			issued.code,
		);
		expect(signedIn.user.phone).toBe(PHONE);
	});

	it('answers an inactive user too, as findByEmail does', async () => {
		const app = phoneFirst();
		const session = await signedUp(app);
		await app.auth.member.setActive(session.user, false);

		expect((await app.auth.member.findByPhone(PHONE))?.active).toBe(false);
	});
});
