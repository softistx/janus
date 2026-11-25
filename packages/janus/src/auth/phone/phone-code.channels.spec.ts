import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { passkeyRecord } from '../../conformance/fixtures';
import { totpCode } from '../../testing';
import {
	channels,
	squatterEmail,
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

describe('the first proof of a channel on a type with both (D7)', () => {
	it('of the phone, with the e-mail proved: refused, the account untouched, and the unproved number detached', async () => {
		const app = channels();
		// The rightful e-mail holder, or a squatter who proved their own e-mail
		// and put somebody else's number on the account.
		const user = await app.auth.patient.create({
			email: victimEmail,
			password: app.password,
		});
		const session = await app.byEmail(victimEmail);
		await app.auth.patient.setPassword(user, app.password);
		await app.auth.patient.update(user, { phone: adaPhone });

		expect(await rejection(app.byPhone(adaPhone))).toMatchObject({
			code: 'PHONE_CHANGE_NEEDS_PROOF',
		});
		const after = await app.auth.patient.get(user.id);
		expect(after).toMatchObject({ hasPassword: true, emailVerified: true });
		expect(after.phone).toBeUndefined();
		if (session.status !== 'signedIn') throw new Error('expected a session');
		expect(await app.auth.authenticate(bearer(session.token))).not.toBeNull();
		// The number is free: its holder can have an account of their own.
		const theirs = await app.auth.patient.create({
			email: 'grace@example.test',
			phone: adaPhone,
		});
		expect(theirs.phone).toBe(adaPhone);
	});

	it('of the phone, with the e-mail unproved: the purge runs, and the e-mail stays, unproved', async () => {
		const app = channels();
		// A squatter signed up with the victim's e-mail and a password of theirs.
		await app.auth.patient.create({
			email: victimEmail,
			phone: adaPhone,
			password: app.password,
		});

		const signedIn = await app.byPhone(adaPhone);

		if (signedIn.status !== 'signedIn') throw new Error('expected a session');
		expect(signedIn.user).toMatchObject({
			phoneVerified: true,
			emailVerified: false,
			hasPassword: false,
		});
	});

	it('of the e-mail, with a squatter’s proved phone: the e-mail wins, the purge runs and the phone is removed', async () => {
		const app = channels();
		// A squatter signed up with the victim's e-mail and their own number,
		// and proved the number.
		await app.auth.patient.create({
			email: victimEmail,
			phone: squatterPhone,
			password: app.password,
		});
		const squatter = await app.byPhone(squatterPhone);
		if (squatter.status !== 'signedIn') throw new Error('expected a session');

		const victim = await app.byEmail(victimEmail);

		if (victim.status !== 'signedIn') throw new Error('expected a session');
		expect(victim.user).toMatchObject({
			emailVerified: true,
			phoneVerified: false,
			hasPassword: false,
		});
		expect(victim.user.phone).toBeUndefined();
		expect(await app.auth.authenticate(bearer(squatter.token))).toBeNull();
		expect(await app.auth.patient.phoneCode.request(squatterPhone)).toBeNull();
	});

	it('of the e-mail by a password reset, with a squatter’s proved phone: the phone is removed too', async () => {
		const app = channels();
		await app.auth.patient.create({
			email: victimEmail,
			phone: squatterPhone,
			password: app.password,
		});
		await app.byPhone(squatterPhone);

		const link = await app.auth.patient.resetPassword.request(victimEmail);
		if (link === null) throw new Error('expected a reset link');
		const reset = await app.auth.patient.resetPassword.confirm(
			link.token,
			'a new password of hers',
		);

		expect(reset).toMatchObject({ emailVerified: true, phoneVerified: false });
		expect(reset.phone).toBeUndefined();
		expect(await app.auth.patient.phoneCode.request(squatterPhone)).toBeNull();
	});

	it('of the e-mail, with the victim’s unproved number on a squatter’s account: the number is removed', async () => {
		const app = channels();
		// A squatter put the victim's number beside their own e-mail.
		await app.auth.patient.create({ email: squatterEmail, phone: adaPhone });

		const squatter = await app.byEmail(squatterEmail);

		if (squatter.status !== 'signedIn') throw new Error('expected a session');
		expect(squatter.user.phone).toBeUndefined();
		// The number is free for its holder.
		const theirs = await app.auth.patient.create({
			email: victimEmail,
			phone: adaPhone,
		});
		expect(theirs.phone).toBe(adaPhone);
	});

	it('sends the first proof’s events in order: phoneVerified, passwordChanged, then secondFactorDisabled', async () => {
		const app = channels();
		// A factor on an account whose phone was never proved: legacy data, or
		// a store write — enrolling one is refused now.
		const user = await app.auth.patient.create({
			email: victimEmail,
			phone: adaPhone,
			password: app.password,
		});
		const record = await app.store.users.findUser(user.id);
		if (record === null) throw new Error('expected the user');
		await app.store.users.updateUser(
			user.id,
			{
				updatedAt: new Date(record.updatedAt.getTime() + 1),
				secondFactor: {
					method: 'totp',
					secret: 'sealed',
					confirmedAt: record.updatedAt,
					lastStep: 0,
					recoveryCodes: [],
				},
			},
			record.version,
		);
		app.events.length = 0;

		await app.byPhone(adaPhone);

		expect(
			app.events
				.map((event) => event.type)
				.filter((type) =>
					[
						'user.phoneVerified',
						'user.passwordChanged',
						'user.secondFactorDisabled',
					].includes(type),
				),
		).toEqual([
			'user.phoneVerified',
			'user.passwordChanged',
			'user.secondFactorDisabled',
		]);
	});
});
