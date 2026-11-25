import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { passkeyRecord } from '../../conformance/fixtures';
import { totpCode } from '../../testing';
import {
	channels,
	squatterPhone,
	victimEmail,
} from './phone-code.channels.fixtures';
import { adaPhone } from './phone-code.fixtures';

describe('the second factor and an unproved phone (D6)', () => {
	it('refuses update setting a phone on a user who holds a factor: PHONE_CHANGE_NEEDS_PROOF, nothing written', async () => {
		const app = channels();
		const user = await app.auth.patient.create({ email: victimEmail });
		await app.byEmail(victimEmail);
		await app.withFactor(user);

		expect(
			await rejection(app.auth.patient.update(user, { phone: squatterPhone })),
		).toMatchObject({ code: 'PHONE_CHANGE_NEEDS_PROOF' });
		expect((await app.auth.patient.get(user.id)).phone).toBeUndefined();
	});

	it('refuses update moving the phone of a user who holds a factor', async () => {
		const app = channels();
		const user = await app.auth.patient.create({ email: victimEmail });
		await app.byEmail(victimEmail);
		await app.withFactor(user);
		// Cleared, it is allowed: nothing unproved is left.
		expect(
			(await app.auth.patient.update(user, { phone: undefined })).phone,
		).toBeUndefined();

		expect(
			await rejection(app.auth.patient.update(user, { phone: adaPhone })),
		).toMatchObject({ code: 'PHONE_CHANGE_NEEDS_PROOF' });
	});

	it('refuses update setting a phone on a user who holds a passkey', async () => {
		const app = channels();
		const user = await app.auth.patient.create({ email: victimEmail });
		await app.byEmail(victimEmail);
		await app.store.passkeys?.insertPasskey(passkeyRecord({ userId: user.id }));

		expect(
			await rejection(app.auth.patient.update(user, { phone: adaPhone })),
		).toMatchObject({
			code: 'PHONE_CHANGE_NEEDS_PROOF',
			message: expect.stringContaining('holds a passkey'),
		});
	});

	it('refuses activating a factor enrolled before an unproved number was stored', async () => {
		const app = channels();
		const user = await app.auth.patient.create({ email: victimEmail });
		await app.byEmail(victimEmail);
		const { secret } = await app.auth.patient.secondFactor.enroll(user);
		// A number written beside the waiting factor by a store write.
		const record = await app.store.users.findUser(user.id);
		if (record === null) throw new Error('expected the user');
		await app.store.users.updateUser(
			user.id,
			{
				updatedAt: new Date(record.updatedAt.getTime() + 1),
				fields: { ...record.fields, phone: adaPhone },
				logins: [...record.logins, adaPhone],
			},
			record.version,
		);

		expect(
			await rejection(
				app.auth.patient.secondFactor.activate(
					user,
					totpCode(secret, app.clock.now()),
				),
			),
		).toMatchObject({ code: 'PHONE_CHANGE_NEEDS_PROOF' });
	});

	it('refuses enrolling a factor or registering a passkey while the phone is set and unproved', async () => {
		const app = channels();
		const user = await app.auth.patient.create({
			email: victimEmail,
			phone: squatterPhone,
		});
		await app.byEmail(victimEmail);
		// The e-mail's first proof dropped the unproved number; set one again.
		await app.auth.patient.update(user, { phone: adaPhone });

		expect(
			await rejection(app.auth.patient.secondFactor.enroll(user)),
		).toMatchObject({ code: 'PHONE_CHANGE_NEEDS_PROOF' });
		expect(
			await rejection(app.auth.patient.passkeys.registrationOptions(user)),
		).toMatchObject({ code: 'PHONE_CHANGE_NEEDS_PROOF' });
	});
});
