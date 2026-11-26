import { describe, expect, it } from 'bun:test';
import { changing, NEW_PHONE, signedIn } from './change-phone.fixtures';

describe('changePhone races', () => {
	it('two concurrent confirmations of one challenge: one wins, the other is refused', async () => {
		const app = changing();
		const { request, user } = await signedIn(app);
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);

		const results = await Promise.allSettled([
			app.auth.patient.changePhone.confirm(
				request,
				issued.challenge,
				issued.code,
			),
			app.auth.patient.changePhone.confirm(
				request,
				issued.challenge,
				issued.code,
			),
		]);

		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
		expect((await app.auth.patient.get(user.id)).phone).toBe(NEW_PHONE);
	});

	it('two users asking for one number: both are issued a code, the first to confirm holds it', async () => {
		const app = changing();
		const ada = await signedIn(app);
		const issuedAda = await app.auth.patient.changePhone.request(
			ada.user,
			NEW_PHONE,
		);
		const grace = await app.auth.patient.create({
			email: 'grace@example.test',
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
	});
});
