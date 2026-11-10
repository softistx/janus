import { describe, expect, it } from 'bun:test';
import {
	ACTIVATE,
	ada,
	adaWithTotp,
	CONFIRM,
	CONFIRM_STEP_UP,
	codeAt,
	cookieOf,
	DISABLE,
	ENROLL,
	email,
	password,
	RECOVER,
	REGENERATE,
	REQUEST_STEP_UP,
	SIGN_IN,
	STATUS,
	setup,
} from './resolvers.fixtures';

/** The first TOTP step after `code` was used: the next code the app shows. */
const later = (h: ReturnType<typeof setup>, ms = 30_000) => h.clock.advance(ms);

describe('secondFactorResolvers: the factor', () => {
	it('enrolls, activates and counts the recovery codes', async () => {
		const h = setup();
		const { cookie } = await ada(h);
		expect(
			(await h.ask(STATUS, { cookie })).body.data?.['secondFactor'],
		).toEqual({
			enabled: false,
			recoveryCodesLeft: null,
		});
		const enrolled = await h.ask(ENROLL, { cookie });
		const { secret, uri } = enrolled.body.data?.['enrollSecondFactor'] ?? {};
		expect(uri).toStartWith('otpauth://totp/Clinic:');
		const activated = await h.ask(
			ACTIVATE,
			{ cookie },
			{ c: codeAt(h, secret) },
		);
		expect(
			activated.body.data?.['activateSecondFactor'].recoveryCodes,
		).toHaveLength(10);
		expect(
			(await h.ask(STATUS, { cookie })).body.data?.['secondFactor'],
		).toEqual({
			enabled: true,
			recoveryCodesLeft: 10,
		});
	});

	it('refuses a wrong first code and an enrolment over an active factor', async () => {
		const h = setup();
		const { cookie } = await ada(h);
		await h.ask(ENROLL, { cookie });
		const wrong = await h.ask(ACTIVATE, { cookie }, { c: '000000' });
		expect(wrong.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
		const t = setup();
		const { cookie: active } = await adaWithTotp(t);
		const again = await t.ask(ENROLL, { cookie: active });
		expect(again.body.errors?.[0]?.extensions?.['code']).toBe(
			'SECOND_FACTOR_ACTIVE',
		);
	});

	it('needs a signed-in user', async () => {
		const h = setup();
		const out = await h.ask(ENROLL);
		expect(out.status).toBe(401);
		expect(out.body.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
	});

	it('regenerates the recovery codes on a current code', async () => {
		const h = setup();
		const { cookie, secret, recoveryCodes } = await adaWithTotp(h);
		later(h);
		const out = await h.ask(REGENERATE, { cookie }, { c: codeAt(h, secret) });
		const fresh = out.body.data?.['regenerateRecoveryCodes']
			.recoveryCodes as string[];
		expect(fresh).toHaveLength(10);
		expect(fresh).not.toContain(recoveryCodes[0]);
		const wrong = await h.ask(REGENERATE, { cookie }, { c: '000000' });
		expect(wrong.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
	});

	it('disables on a current code, and refuses a wrong one or no factor', async () => {
		const h = setup();
		const { cookie, secret } = await adaWithTotp(h);
		later(h);
		const wrong = await h.ask(DISABLE, { cookie }, { c: '000000' });
		expect(wrong.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
		later(h);
		const out = await h.ask(DISABLE, { cookie }, { c: codeAt(h, secret) });
		expect(out.body.data?.['disableSecondFactor']).toBe(true);
		expect(
			(await h.ask(STATUS, { cookie })).body.data?.['secondFactor'].enabled,
		).toBe(false);
		const none = await h.ask(DISABLE, { cookie }, { c: '123456' });
		expect(none.body.errors?.[0]?.extensions?.['code']).toBe(
			'SECOND_FACTOR_NOT_ENROLLED',
		);
	});
});

describe('secondFactorResolvers: signing in', () => {
	it('answers the challenge, then confirms it and sets the cookie', async () => {
		const h = setup();
		const { secret } = await adaWithTotp(h);
		later(h);
		const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const challenge = first.body.data?.['signIn'];
		expect(challenge.__typename).toBe('JanusSecondFactorChallenge');
		expect(challenge.methods).toEqual(['totp']);
		expect(challenge.passkeyOptions).toBeNull();
		const done = await h.ask(
			CONFIRM,
			{},
			{ c: challenge.challenge, k: codeAt(h, secret) },
		);
		const signedIn = done.body.data?.['confirmSecondFactor'];
		expect(signedIn.user.email).toBe(email);
		expect(signedIn.token).toBeNull();
		expect(signedIn.recoveryCodesLeft).toBeNull();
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
		const out = await h.ask(CONFIRM, {}, { c: challenge, k: '000000' });
		expect(out.status).toBe(401);
		expect(out.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
		expect(out.body.errors?.[0]?.extensions?.['attemptsLeft']).toBe(4);
		expect(out.cookies).toEqual([]);
	});

	it('answers the token with answerToken, and sets no cookie', async () => {
		const h = setup({ answerToken: true });
		const { secret } = await adaWithTotp(h);
		later(h);
		const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const { challenge } = first.body.data?.['signIn'] ?? {};
		const out = await h.ask(
			CONFIRM,
			{},
			{ c: challenge, k: codeAt(h, secret) },
		);
		expect(typeof out.body.data?.['confirmSecondFactor'].token).toBe('string');
		expect(out.cookies).toEqual([]);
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
		later(h);
		const first = await h.ask(SIGN_IN, {}, { e: email, p: password });
		const { challenge } = first.body.data?.['signIn'] ?? {};
		const out = await h.ask(
			CONFIRM,
			{},
			{ c: challenge, k: codeAt(h, secret) },
		);
		expect(out.body.data?.['confirmSecondFactor'].newDevice).toBe(true);
		expect(out.cookies.length).toBe(2);
	});
});

describe('secondFactorResolvers: step-up and policy', () => {
	it('steps up with the app code, and answers when the proof ends', async () => {
		const h = setup({ freshWithin: '10m' });
		const { cookie, secret } = await adaWithTotp(h);
		later(h);
		const issued = await h.ask(REQUEST_STEP_UP, { cookie });
		const request = issued.body.data?.['requestStepUp'];
		expect(request.via).toBe('secondFactor');
		const done = await h.ask(
			CONFIRM_STEP_UP,
			{ cookie },
			{ c: request.challenge, k: codeAt(h, secret) },
		);
		const { confirmedAt, confirmedUntil } =
			done.body.data?.['confirmStepUp'] ?? {};
		expect(
			new Date(confirmedUntil).getTime() - new Date(confirmedAt).getTime(),
		).toBe(600_000);
		const viewer = await h.ask(
			`{ viewer { sessionConfirmedUntil secondFactor { enabled } } }`,
			{ cookie },
		);
		expect(viewer.body.data?.['viewer'].sessionConfirmedUntil).toBe(
			confirmedUntil,
		);
		expect(viewer.body.data?.['viewer'].secondFactor.enabled).toBe(true);
	});

	it('mails the step-up code through sendStepUpCode for a user with no factor', async () => {
		const sent: { email: string; code: string }[] = [];
		const h = setup({
			sendStepUpCode: (issued) => {
				sent.push({ email: issued.email, code: issued.code });
			},
		});
		const { cookie } = await ada(h);
		const issued = await h.ask(REQUEST_STEP_UP, { cookie });
		const request = issued.body.data?.['requestStepUp'];
		expect(request.via).toBe('email');
		expect(sent).toHaveLength(1);
		expect(JSON.stringify(issued.body)).not.toContain(sent[0]?.code ?? 'x');
		const done = await h.ask(
			CONFIRM_STEP_UP,
			{ cookie },
			{ c: request.challenge, k: sent[0]?.code as string },
		);
		expect(done.body.data?.['confirmStepUp'].confirmedUntil).toBeNull();
		const wrong = await h.ask(REQUEST_STEP_UP, { cookie });
		const bad = await h.ask(
			CONFIRM_STEP_UP,
			{ cookie },
			{ c: wrong.body.data?.['requestStepUp'].challenge, k: '000000' },
		);
		expect(bad.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
	});

	it('refuses an e-mailed step-up when no sendStepUpCode was given', async () => {
		const h = setup();
		const { cookie } = await ada(h);
		const out = await h.ask(REQUEST_STEP_UP, { cookie });
		expect(out.body.data).toBeNull();
		expect(out.body.errors?.[0]?.message).toBe('Unexpected error.');
	});

	it('asks a stale session for a step-up before a write, with freshWithin', async () => {
		const h = setup({ freshWithin: '10m' });
		const { cookie } = await ada(h);
		h.clock.advance(11 * 60_000);
		const out = await h.ask(ENROLL, { cookie });
		expect(out.status).toBe(403);
		expect(out.body.errors?.[0]?.extensions?.['code']).toBe('STEP_UP_REQUIRED');
	});

	it('runs the guard before each write and lets it refuse', async () => {
		const seen: string[] = [];
		const h = setup({
			guard: (action) => {
				seen.push(action);
				if (action === 'disable') throw new Error('policy');
			},
		});
		const { cookie, secret } = await adaWithTotp(h);
		await h.ask(ENROLL, { cookie }); // refused by the core: active
		later(h);
		const out = await h.ask(DISABLE, { cookie }, { c: codeAt(h, secret) });
		expect(out.body.errors).toBeDefined();
		expect(seen).toEqual(['enroll', 'disable']);
		expect(
			(await h.ask(STATUS, { cookie })).body.data?.['secondFactor'].enabled,
		).toBe(true);
	});

	it('throws at wiring when auth carries no secondFactor surface', async () => {
		const { secondFactorResolvers } = await import('./index');
		const bare = {
			authenticate: async () => null,
			cookie: { serialize: () => '' },
		};
		expect(() => secondFactorResolvers({ auth: bare } as never)).toThrow(
			TypeError,
		);
		expect(() =>
			secondFactorResolvers({ auth: bare, type: 'staff' } as never),
		).toThrow(/auth\.staff/);
	});
});
