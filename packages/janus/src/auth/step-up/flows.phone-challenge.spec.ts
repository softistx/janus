import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	changing,
	NEW_PHONE,
	other,
	signedIn,
} from '../phone/change-phone.fixtures';

describe('stepUp: a changePhone challenge is not a step-up', () => {
	async function asked() {
		const app = changing();
		const ada = await signedIn(app);
		const issued = await app.auth.patient.changePhone.request(
			ada.user,
			NEW_PHONE,
		);
		return { app, ...ada, issued };
	}

	it('stepUp.confirm refuses its code as TOKEN_UNKNOWN and writes nothing', async () => {
		const { app, request, issued, user } = await asked();

		expect(
			await rejection(
				app.auth.patient.stepUp.confirm(request, issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect((await app.auth.patient.get(user.id)).phone).toBeUndefined();
	});

	it('counts the attempt: five wrong tries spend the challenge, even for changePhone', async () => {
		const { app, request, issued } = await asked();

		for (let i = 0; i < 5; i += 1) {
			await rejection(
				app.auth.patient.stepUp.confirm(
					request,
					issued.challenge,
					other(issued.code),
				),
			);
		}

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('stepUp.confirmPasskey refuses it as TOKEN_UNKNOWN', async () => {
		const { app, request, issued } = await asked();

		expect(
			await rejection(
				app.auth.patient.stepUp.confirmPasskey(request, issued.challenge, {}),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});

	it('and an e-mailed step-up code never confirms changePhone', async () => {
		const { app, request, user } = await asked();
		const stepUp = await app.auth.patient.stepUp.request(user);

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					stepUp.challenge,
					'code' in stepUp ? String(stepUp.code) : '000000',
				),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});
});
