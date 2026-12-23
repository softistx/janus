import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { liveApp, phone } from '../live-all.fixtures';

describe("phoneCode with signInCode.live: 'all'", () => {
	it('leaves an earlier phone code and an e-mailed one confirmable', async () => {
		const { signUp, auth, code, sms } = liveApp();
		await signUp();
		const first = await sms();
		await sms();
		await code();

		expect(
			(await auth.patient.phoneCode.confirm(first.challenge, first.code))
				.status,
		).toBe('signedIn');
	});

	it('spends the other codes of both channels once one is confirmed', async () => {
		const { signUp, auth, code, sms } = liveApp();
		await signUp();
		const [first, second] = [await sms(), await sms()];
		const mailed = await code();

		await auth.patient.phoneCode.confirm(second.challenge, second.code);

		expect(
			await rejection(
				auth.patient.phoneCode.confirm(first.challenge, first.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(
			await rejection(
				auth.patient.signInCode.confirm(mailed.challenge, mailed.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('spends the phone codes once the e-mailed one is confirmed', async () => {
		const { signUp, auth, code, sms } = liveApp();
		await signUp();
		const texted = await sms();
		const mailed = await code();

		await auth.patient.signInCode.confirm(mailed.challenge, mailed.code);

		expect(
			await rejection(
				auth.patient.phoneCode.confirm(texted.challenge, texted.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('spends the other sign-up codes of a number once one creates its user', async () => {
		const { auth } = liveApp();
		const request = async () => {
			const issued = await auth.member.phoneCode.request(phone);
			if (issued === null) throw new Error('expected a sign-up code');
			return issued;
		};
		const first = await request();
		const second = await request();

		expect(
			(await auth.member.phoneCode.confirm(first.challenge, first.code)).status,
		).toBe('signedIn');
		expect(
			await rejection(
				auth.member.phoneCode.confirm(second.challenge, second.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it("spends the winner's codes and the sign-up ones when the number was taken meanwhile", async () => {
		const { auth } = liveApp();
		const request = async () => {
			const issued = await auth.member.phoneCode.request(phone);
			if (issued === null) throw new Error('expected a code');
			return issued;
		};
		const [first, second] = [await request(), await request()];
		const winner = await auth.member.create({ phone });
		const theirs = await request();

		const result = await auth.member.phoneCode.confirm(
			first.challenge,
			first.code,
		);

		expect(result.user?.id).toBe(winner.id);
		for (const other of [second, theirs]) {
			expect(
				await rejection(
					auth.member.phoneCode.confirm(other.challenge, other.code),
				),
			).toMatchObject({ code: 'TOKEN_SPENT' });
		}
	});

	it("keeps one code across both channels under 'latest', the default", async () => {
		const { signUp, auth, code, sms } = liveApp({ codes: 'latest' });
		await signUp();
		const texted = await sms();
		await code();

		expect(
			await rejection(
				auth.patient.phoneCode.confirm(texted.challenge, texted.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});
});
