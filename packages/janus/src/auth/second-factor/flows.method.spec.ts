import { describe, expect, it } from 'bun:test';
import { challenged, enrolled, setup } from '../../../test/second-factor';

describe('which second factor opened the session', () => {
	it("names the app's code `totp`, and keeps its amr", async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { secret } = await enrolled(context);

		const signedIn = await auth.secondFactor.confirm(
			await challenged(auth),
			codeOf(secret),
		);

		expect(signedIn.method).toBe('totp');
		expect(signedIn.session.amr).toEqual(
			expect.arrayContaining(['pwd', 'otp', 'mfa']),
		);
	});

	it('names a recovery code `recovery`, and records `rec` instead of `otp`', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { recoveryCodes, secret } = await enrolled(context);
		const [code = ''] = recoveryCodes;

		const recovered = await auth.secondFactor.recover(
			await challenged(auth),
			code,
		);
		const confirmed = await auth.secondFactor.confirm(
			await challenged(auth),
			codeOf(secret),
		);

		expect(recovered.method).toBe('recovery');
		expect(recovered.session.amr).toEqual(['pwd', 'rec', 'mfa']);
		expect(confirmed.session.amr).toEqual(['pwd', 'otp', 'mfa']);
	});
});
