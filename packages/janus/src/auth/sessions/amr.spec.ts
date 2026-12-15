import { describe, expect, it } from 'bun:test';
import { runInNewContext } from 'node:vm';
import { ada, bearer, password, setup } from '../../../test/auth';
import {
	challenged,
	enrolled,
	setup as secondFactor,
} from '../../../test/second-factor';
import { isMultiFactor, provenAt } from './amr';

describe('session.amr', () => {
	it('records pwd for a password sign-in and sign-up, and [] where nothing was proved', async () => {
		const { auth } = setup();
		const signedUp = await auth.signUp({ ...ada, password });
		expect(signedUp.session.amr).toEqual(['pwd']);

		const signedIn = await auth.signIn({ email: ada.email, password });
		if (signedIn.status !== 'signedIn') throw new Error('expected a session');
		expect(signedIn.session.amr).toEqual(['pwd']);
		const current = await auth.authenticate(bearer(signedIn.token));
		expect(current?.session.amr).toEqual(['pwd']);
		expect(current && isMultiFactor(current.session)).toBe(false);

		const proven = await auth.signInProven(signedUp.user);
		if (proven.status !== 'signedIn') throw new Error('expected a session');
		expect(proven.session.amr).toEqual([]);
	});

	it('records otp for an e-mailed code and a magic link', async () => {
		const { auth } = setup();
		await auth.signUp({ ...ada, password });
		const code = await auth.signInCode.request(ada.email);
		if (code === null) throw new Error('expected a code');
		const byCode = await auth.signInCode.confirm(code.challenge, code.code);
		if (byCode.status !== 'signedIn') throw new Error('expected a session');
		expect(byCode.session.amr).toEqual(['otp']);

		const link = await auth.magicLink.request(ada.email);
		if (link === null) throw new Error('expected a link');
		const byLink = await auth.magicLink.confirm(link.token);
		if (byLink.status !== 'signedIn') throw new Error('expected a session');
		expect(byLink.session.amr).toEqual(['otp']);
	});

	it('carries the first factor through the second factor, then extends it at a step-up', async () => {
		const context = secondFactor();
		const { auth, codeOf, clock } = context;
		const factor = await enrolled(context);
		const challenge = await auth.signIn({ email: ada.email, password });
		if (challenge.status !== 'secondFactor') throw new Error('expected one');
		const signed = await auth.secondFactor.confirm(
			challenge.challenge,
			codeOf(factor.secret),
		);
		expect(signed.session.amr).toEqual(['pwd', 'otp', 'mfa']);
		expect(isMultiFactor(signed.session)).toBe(true);

		clock.advance(30_000);
		const issued = await auth.stepUp.request(factor.user);
		const confirmed = await auth.stepUp.confirm(
			bearer(signed.token),
			issued.challenge,
			codeOf(factor.secret),
		);
		expect(confirmed.amr).toEqual(['pwd', 'otp', 'mfa']);
		expect(confirmed.authenticatedAt).toEqual(clock.now());
		const current = await auth.authenticate(bearer(signed.token));
		expect(current?.session.amr).toEqual(['pwd', 'otp', 'mfa']);
	});

	it('adds the step-up’s methods to a session that held none of them', async () => {
		const { auth, clock } = setup();
		const { user, token } = await auth.signUp({ ...ada, password });
		const request = bearer(token);
		const issued = await auth.stepUp.request(user);
		if (!('code' in issued)) throw new Error('expected an e-mailed code');
		clock.advance(1_000);
		const confirmed = await auth.stepUp.confirm(
			request,
			issued.challenge,
			issued.code,
		);
		expect(confirmed.amr).toEqual(['pwd', 'otp']);
	});

	it('records the recovery code as a second factor after the first', async () => {
		const context = secondFactor();
		const { auth } = context;
		const { recoveryCodes } = await enrolled(context);
		const signed = await auth.secondFactor.recover(
			await challenged(auth),
			recoveryCodes[0] ?? '',
		);
		expect(signed.session.amr).toEqual(['pwd', 'rec', 'mfa']);
		expect(isMultiFactor(signed.session)).toBe(true);
	});
});

describe('provenAt', () => {
	const now = new Date(10);
	const at = (value: unknown) => provenAt(value, now, 'w', 'at');

	it('copies a Date and ignores a getTime override', () => {
		class Liar extends Date {
			override getTime() {
				return 999;
			}
		}
		const copy = at(new Liar(5));
		expect(copy.getTime()).toBe(5);
		expect(copy).not.toBeInstanceOf(Liar);
	});

	it('refuses a Proxy of a Date and a non-Date', () => {
		expect(() => at(new Proxy(new Date(5), {}))).toThrow(TypeError);
		expect(() => at({ getTime: () => 5 })).toThrow(TypeError);
		expect(() => at(new Date(Number.NaN))).toThrow(TypeError);
		expect(() => at(new Date(11))).toThrow(TypeError);
	});

	it('accepts a Date from another realm', () => {
		expect(at(runInNewContext('new Date(5)')).getTime()).toBe(5);
	});
});
