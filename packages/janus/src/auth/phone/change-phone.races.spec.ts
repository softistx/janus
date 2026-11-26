import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	changing,
	NEW_PHONE,
	OLD_PHONE,
	signedIn,
} from './change-phone.fixtures';

describe('changePhone races', () => {
	it('two concurrent confirmations of one challenge: one wins, the other is TOKEN_SPENT, one event, one write', async () => {
		const app = changing();
		const { request, user } = await signedIn(app);
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);
		const before = await app.store.users.findUser(user.id);

		const confirm = () =>
			app.auth.patient.changePhone.confirm(
				request,
				issued.challenge,
				issued.code,
			);
		const results = await Promise.allSettled([confirm(), confirm()]);

		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
		const lost = results.find((r) => r.status === 'rejected');
		expect(lost?.status === 'rejected' ? lost.reason : null).toMatchObject({
			code: 'TOKEN_SPENT',
		});
		expect((await app.auth.patient.get(user.id)).phone).toBe(NEW_PHONE);
		expect(app.types().filter((t) => t === 'user.phoneChanged')).toHaveLength(
			1,
		);
		expect((await app.store.users.findUser(user.id))?.version).toBe(
			(before?.version ?? 0) + 1,
		);
	});

	it('two users asking for one number: both are issued a code, the first to confirm holds it and the second is LOGIN_TAKEN', async () => {
		const app = changing();
		const ada = await signedIn(app);
		const issuedAda = await app.auth.patient.changePhone.request(
			ada.user,
			NEW_PHONE,
		);
		const grace = await app.auth.patient.create({
			email: 'grace@example.test',
			password: 'correct horse battery',
		});
		const issuedGrace = await app.auth.patient.changePhone.request(
			grace,
			NEW_PHONE,
		);
		await app.auth.patient.changePhone.confirm(
			ada.request,
			issuedAda.challenge,
			issuedAda.code,
		);
		expect(issuedGrace.phone).toBe(NEW_PHONE);
		expect((await app.auth.patient.get(ada.user.id)).phone).toBe(NEW_PHONE);

		const graceRequest = await signInAs(app, grace.id, 'grace@example.test');
		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					graceRequest,
					issuedGrace.challenge,
					issuedGrace.code,
				),
			),
		).toMatchObject({ code: 'LOGIN_TAKEN' });
		expect((await app.auth.patient.get(grace.id)).phone).toBeUndefined();
	});

	it('two concurrent requests: never two live codes, and the next request works', async () => {
		const app = changing();
		const { request, user } = await signedIn(app);

		const [first, second] = await Promise.all([
			app.auth.patient.changePhone.request(user, NEW_PHONE),
			app.auth.patient.changePhone.request(user, NEW_PHONE),
		]);

		const outcomes = await Promise.allSettled(
			[first, second].map((issued) =>
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		);
		// Each request spends the other's code, so one or none survives.
		expect(
			outcomes.filter((o) => o.status === 'fulfilled').length,
		).toBeLessThanOrEqual(1);
		const next = await app.auth.patient.changePhone.request(user, NEW_PHONE);
		expect(
			(
				await app.auth.patient.changePhone.confirm(
					request,
					next.challenge,
					next.code,
				)
			).phone,
		).toBe(NEW_PHONE);
	});

	it('changePhone.request and stepUp.request spend each other: one live code per user', async () => {
		const app = changing();
		const { request, user } = await signedIn(app);
		const phoneCode = await app.auth.patient.changePhone.request(
			user,
			NEW_PHONE,
		);
		const appStepUp = await app.auth.patient.stepUp.request(user);
		if (!('code' in appStepUp)) throw new Error('expected an e-mailed code');

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					phoneCode.challenge,
					phoneCode.code,
				),
			),
		).toMatchObject({ code: expect.stringMatching(/^TOKEN_/) });

		const second = await app.auth.patient.changePhone.request(user, NEW_PHONE);
		expect(
			await rejection(
				app.auth.patient.stepUp.confirm(
					request,
					appStepUp.challenge,
					appStepUp.code,
				),
			),
		).toMatchObject({ code: expect.stringMatching(/^TOKEN_/) });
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

	it('a confirm racing an update of the phone: the number written last holds, one of them may be refused, never a torn record', async () => {
		const app = changing();
		const { request, user } = await signedIn(app, {
			phone: OLD_PHONE,
			proved: true,
		});
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);
		const other = '+237600000009';

		await Promise.allSettled([
			app.auth.patient.changePhone.confirm(
				request,
				issued.challenge,
				issued.code,
			),
			app.auth.patient.update(user, { phone: other }),
		]);

		const final = await app.auth.patient.get(user.id);
		expect(final.phone === NEW_PHONE || final.phone === other).toBe(true);
		// A number is proved only through the flow that proves it.
		expect(final.phoneVerified).toBe(final.phone === NEW_PHONE);
	});
});

async function signInAs(
	app: ReturnType<typeof changing>,
	id: string,
	email: string,
) {
	const record = await app.store.users.findUser(id);
	if (record === null) throw new Error('no user');
	await app.store.users.updateUser(
		record.id,
		{ emailVerifiedAt: app.clock.now(), updatedAt: app.clock.now() },
		record.version,
	);
	const signed = await app.auth.patient.signIn({
		email,
		password: 'correct horse battery',
	});
	if (signed.status !== 'signedIn') throw new Error('expected a session');
	return new Headers({ authorization: `Bearer ${signed.token}` });
}
