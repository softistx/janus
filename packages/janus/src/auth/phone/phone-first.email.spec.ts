import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	EMAIL,
	PHONE,
	phoneFirst,
	signedUp,
	withProvedEmail,
} from './phone-first.fixtures';

describe('changeEmail on a phone-first type', () => {
	it('gives a user with no e-mail a proved one, and keeps the phone and the session', async () => {
		const app = phoneFirst();
		const session = await signedUp(app);

		const sent = await app.auth.member.changeEmail.send(session.user, EMAIL);
		expect(sent.email).toBe(EMAIL);
		const user = await app.auth.member.changeEmail.confirm(sent.token, {
			user: session.user,
		});

		expect(user).toMatchObject({
			email: EMAIL,
			emailVerified: true,
			phone: PHONE,
			phoneVerified: true,
		});
		expect((await app.auth.authenticate(bearer(session.token)))?.user.id).toBe(
			user.id,
		);
	});
});

describe('verifyEmail on a phone-first type', () => {
	it('proves an e-mail the application set, and the phone stays the anchor', async () => {
		const app = phoneFirst();
		const session = await signedUp(app);
		const set = await app.auth.member.update(session.user, { email: EMAIL });
		expect(set.emailVerified).toBe(false);

		const sent = await app.auth.member.verifyEmail.send(set);
		const user = await app.auth.member.verifyEmail.confirm(sent.token);

		expect(user).toMatchObject({
			email: EMAIL,
			emailVerified: true,
			phone: PHONE,
			phoneVerified: true,
		});
		expect(await app.auth.authenticate(bearer(session.token))).not.toBeNull();
	});

	it('proveFirst proves the e-mail of a phone-anchored account without a purge', async () => {
		const app = phoneFirst();
		const session = await signedUp(app);
		const set = await app.auth.member.update(session.user, { email: EMAIL });

		const answer = await app.auth.member.verifyEmail.proveFirst(set);

		expect(answer.proved).toBe(true);
		expect(answer.user).toMatchObject({
			email: EMAIL,
			emailVerified: true,
			phone: PHONE,
			phoneVerified: true,
		});
		// The first proof of a channel the phone already anchors ends nothing.
		expect(await app.auth.authenticate(bearer(session.token))).not.toBeNull();
	});

	it('a user with no e-mail has nothing to verify', async () => {
		const app = phoneFirst();
		const session = await signedUp(app);

		expect(
			await rejection(app.auth.member.verifyEmail.send(session.user)),
		).toMatchObject({ code: 'NOT_FOUND' });
	});
});

describe('signInCode on a phone-first type', () => {
	it('signs in by a proved e-mail, the fallback channel', async () => {
		const app = phoneFirst();
		const { user } = await withProvedEmail(app);

		const issued = await app.auth.member.signInCode.request(EMAIL);
		if (issued === null) throw new Error('expected a code');
		expect(issued.user.id).toBe(user.id);
		const signedIn = await app.auth.member.signInCode.confirm(
			issued.challenge,
			issued.code,
		);

		expect(signedIn.user).toMatchObject({
			id: user.id,
			phone: PHONE,
			phoneVerified: true,
			emailVerified: true,
		});
	});

	it('keeps one code live per user across the two channels', async () => {
		const app = phoneFirst();
		await withProvedEmail(app);
		const byEmail = await app.auth.member.signInCode.request(EMAIL);
		const byPhone = await app.auth.member.phoneCode.request(PHONE);
		if (byEmail === null || byPhone === null) throw new Error('expected codes');

		expect(
			await rejection(
				app.auth.member.signInCode.confirm(byEmail.challenge, byEmail.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(
			(await app.auth.member.phoneCode.confirm(byPhone.challenge, byPhone.code))
				.user.phone,
		).toBe(PHONE);
	});

	it('answers nobody for an address no user holds', async () => {
		const app = phoneFirst();
		await signedUp(app);

		expect(await app.auth.member.signInCode.request(EMAIL)).toBeNull();
	});

	it('answers nobody for an unproved e-mail on an account its phone anchors', async () => {
		const app = phoneFirst();
		const session = await signedUp(app);
		await app.auth.member.update(session.user, { email: EMAIL });

		expect(await app.auth.member.signInCode.request(EMAIL)).toBeNull();
		// Nothing of the account was touched.
		expect(await app.auth.authenticate(bearer(session.token))).not.toBeNull();
		expect(await app.auth.member.get(session.user.id)).toMatchObject({
			phoneVerified: true,
			emailVerified: false,
		});
	});

	it('an e-mail never proved beside a phone never proved wins its first proof, as on any type with both channels', async () => {
		const app = phoneFirst();
		const created = await app.auth.member.create({
			phone: PHONE,
			email: EMAIL,
		});
		expect(created).toMatchObject({ phoneVerified: false });

		const issued = await app.auth.member.signInCode.request(EMAIL);
		if (issued === null) throw new Error('expected a code');
		const signedIn = await app.auth.member.signInCode.confirm(
			issued.challenge,
			issued.code,
		);

		expect(signedIn.user).toMatchObject({
			email: EMAIL,
			emailVerified: true,
			phoneVerified: false,
		});
	});
});

describe('the first proof of a phone on a phone-first type', () => {
	it('detaches an e-mail nobody proved, as it always cleared the other channel', async () => {
		const app = phoneFirst();
		const created = await app.auth.member.create({
			phone: PHONE,
			email: EMAIL,
		});
		const issued = await app.auth.member.phoneCode.request(PHONE);
		if (issued === null) throw new Error('expected a code');

		const signedIn = await app.auth.member.phoneCode.confirm(
			issued.challenge,
			issued.code,
		);

		expect(signedIn.user.id).toBe(created.id);
		expect(signedIn.user).toMatchObject({ phoneVerified: true });
		expect(signedIn.user.email).toBeUndefined();
	});
});
