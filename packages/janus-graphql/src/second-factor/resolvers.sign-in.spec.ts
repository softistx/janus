import { describe, expect, it } from 'bun:test';
import {
	adaWithTotp,
	CONFIRM,
	codeOf,
	cookieOf,
	email,
	password,
	RECOVER,
	SIGN_IN,
	STATUS,
	setup,
} from './resolvers.fixtures';

describe('secondFactorResolvers: signing in', () => {
	it('answers the challenge, then confirms it and sets the cookie', async () => {
		const h = setup();
		const { secret } = await adaWithTotp(h);
		h.clock.advance(30_000);
		const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const challenge = first.body.data?.['signIn'];
		expect(challenge.__typename).toBe('JanusSecondFactorChallenge');
		expect(challenge.methods).toEqual(['totp']);
		expect(challenge.passkeyOptions).toBeNull();
		const done = await h.ask(
			CONFIRM,
			{},
			{ c: challenge.challenge, k: codeOf(h, secret) },
		);
		const signedIn = done.body.data?.['confirmSecondFactor'];
		expect(signedIn.user.email).toBe(email);
		expect(signedIn.token).toBeNull();
		expect(signedIn.recoveryCodesLeft).toBeNull();
		expect(signedIn.method).toBe('totp');
		const cookie = cookieOf(done.cookies);
		expect(cookie).toStartWith(`${h.auth.cookie.name}=`);
		expect(
			(await h.ask(STATUS, { cookie })).body.data?.['secondFactor'].enabled,
		).toBe(true);
	});

	it('answers attemptsLeft for a wrong code', async () => {
		const h = setup();
		await adaWithTotp(h);
		const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const { challenge } = first.body.data?.['signIn'] ?? {};
		expect(first.headers.get('cache-control')).toBe('no-store');
		const out = await h.ask(CONFIRM, {}, { c: challenge, k: '000000' });
		expect(out.status).toBe(401);
		expect(out.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
		expect(out.body.errors?.[0]?.extensions?.['attemptsLeft']).toBe(4);
		expect(out.cookies).toEqual([]);
	});

	it('answers the token with answerToken, and sets no cookie', async () => {
		const h = setup({ answerToken: true });
		const { secret } = await adaWithTotp(h);
		h.clock.advance(30_000);
		const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const { challenge } = first.body.data?.['signIn'] ?? {};
		const out = await h.ask(
			CONFIRM,
			{},
			{ c: challenge, k: codeOf(h, secret) },
		);
		expect(typeof out.body.data?.['confirmSecondFactor'].token).toBe('string');
		expect(out.cookies).toEqual([]);
		expect(out.headers.get('cache-control')).toBe('no-store');
	});

	it('recovers with a recovery code, once, and says how many are left', async () => {
		const h = setup();
		const { recoveryCodes } = await adaWithTotp(h);
		const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const { challenge } = first.body.data?.['signIn'] ?? {};
		const done = await h.ask(
			RECOVER,
			{},
			{ c: challenge, k: recoveryCodes[0] as string },
		);
		expect(done.body.data?.['recoverSecondFactor'].recoveryCodesLeft).toBe(9);
		expect(done.body.data?.['recoverSecondFactor'].method).toBe('recovery');
		expect(cookieOf(done.cookies)).toStartWith(`${h.auth.cookie.name}=`);
		const second = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const again = await h.ask(
			RECOVER,
			{},
			{
				c: second.body.data?.['signIn'].challenge,
				k: recoveryCodes[0] as string,
			},
		);
		expect(again.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
	});

	it('tracks the device with device: true', async () => {
		const h = setup({ device: true });
		const { secret } = await adaWithTotp(h);
		h.clock.advance(30_000);
		const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const { challenge } = first.body.data?.['signIn'] ?? {};
		const out = await h.ask(
			CONFIRM,
			{},
			{ c: challenge, k: codeOf(h, secret) },
		);
		expect(out.body.data?.['confirmSecondFactor'].newDevice).toBe(true);
		expect(out.cookies.length).toBe(2);
	});
});
