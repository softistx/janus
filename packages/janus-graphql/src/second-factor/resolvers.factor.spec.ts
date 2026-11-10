import { describe, expect, it } from 'bun:test';
import {
	ACTIVATE,
	ada,
	adaWithTotp,
	codeOf,
	DISABLE,
	ENROLL,
	REGENERATE,
	STATUS,
	setup,
} from './resolvers.fixtures';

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
			{ c: codeOf(h, secret) },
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

	it('answers a secret, recovery codes and nothing else with Cache-Control: no-store', async () => {
		const h = setup();
		const { cookie } = await ada(h);
		const enrolled = await h.ask(ENROLL, { cookie });
		expect(enrolled.headers.get('cache-control')).toBe('no-store');
		const { secret } = enrolled.body.data?.['enrollSecondFactor'] ?? {};
		const activated = await h.ask(
			ACTIVATE,
			{ cookie },
			{ c: codeOf(h, secret) },
		);
		expect(activated.headers.get('cache-control')).toBe('no-store');
		h.clock.advance(30_000);
		const regenerated = await h.ask(
			REGENERATE,
			{ cookie },
			{ c: codeOf(h, secret) },
		);
		expect(regenerated.headers.get('cache-control')).toBe('no-store');
		expect(
			(await h.ask(STATUS, { cookie })).headers.get('cache-control'),
		).toBeNull();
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
		h.clock.advance(30_000);
		const out = await h.ask(REGENERATE, { cookie }, { c: codeOf(h, secret) });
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
		h.clock.advance(30_000);
		const wrong = await h.ask(DISABLE, { cookie }, { c: '000000' });
		expect(wrong.body.errors?.[0]?.extensions?.['code']).toBe('CODE_INVALID');
		h.clock.advance(30_000);
		const out = await h.ask(DISABLE, { cookie }, { c: codeOf(h, secret) });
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
