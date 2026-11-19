import { describe, expect, it } from 'bun:test';
import {
	ada,
	adaGoogle,
	password,
	signInThrough,
	social,
} from '../../../test/social';
import { codeAt, fromBase32, stepAt } from '../totp';

const mapping = {
	acr: { 'urn:example:mfa': ['mfa'] },
	amr: { otp: ['otp'], hwk: ['hwk', 'user'] },
} as const;

async function amrOf(
	options: Parameters<typeof social>[0],
	evidence: { acr?: string; amr?: string[] },
) {
	const harness = social(options);
	const result = await signInThrough(harness, { ...adaGoogle, ...evidence });
	if (result.status !== 'signedIn') throw new Error('expected a session');
	return result.session.amr;
}

describe('social.complete: federatedAmr', () => {
	it('records only fed when the provider maps nothing, whatever it reports', async () => {
		expect(
			await amrOf({}, { acr: 'urn:example:mfa', amr: ['mfa', 'otp'] }),
		).toEqual(['fed']);
	});

	it('adds mfa for a mapped upstream acr', async () => {
		expect(
			await amrOf(
				{ federatedAmr: mapping },
				{ acr: 'urn:example:mfa', amr: ['pwd'] },
			),
		).toEqual(['fed', 'mfa']);
	});

	it('adds the methods of each mapped upstream amr value', async () => {
		expect(
			await amrOf({ federatedAmr: mapping }, { amr: ['pwd', 'otp', 'hwk'] }),
		).toEqual(['fed', 'otp', 'hwk', 'user']);
	});

	it('ignores unmapped values, and inherited keys', async () => {
		expect(
			await amrOf(
				{ federatedAmr: mapping },
				{ acr: 'toString', amr: ['constructor', 'mfa'] },
			),
		).toEqual(['fed']);
	});

	it('refuses a mapping that grants a method outside RFC 8176', () => {
		expect(() =>
			social({ federatedAmr: { acr: { x: ['fed-admin'] } } }),
		).toThrow(TypeError);
	});
});

describe('federatedAmr: hardening', () => {
	it('ignores a malformed reported amr instead of refusing', async () => {
		expect(
			await amrOf({ federatedAmr: mapping }, { amr: 'otp' as never }),
		).toEqual(['fed']);
	});

	it('refuses an unknown key, a non-object table and an empty list', () => {
		for (const bad of [
			{ nope: {} },
			{ acr: 'mfa' },
			{ acr: { x: [] } },
			{ acr: { x: ['fed'] } },
		]) {
			expect(() => social({ federatedAmr: bad as never })).toThrow(TypeError);
		}
	});

	it('never echoes an upstream value in the refusal', () => {
		expect(() =>
			social({ federatedAmr: { acr: { 'https://idp.test/mfa': ['x'] } } }),
		).toThrow(TypeError);
		expect(() =>
			social({ federatedAmr: { acr: { 'https://idp.test/mfa': ['x'] } } }),
		).not.toThrow(/idp\.test/);
	});

	it('records only RFC 8176 methods even from an inherited table', async () => {
		const sneaky = Object.create({ acr: { a: ['admin'] } });
		const { federatedMethods } = await import('./federated-amr');
		expect(federatedMethods(sneaky, { acr: 'a' })).toEqual(['fed']);
		expect(
			federatedMethods({ acr: { a: ['admin', 'mfa'] } } as never, { acr: 'a' }),
		).toEqual(['fed', 'mfa']);
	});

	it('still asks the second factor after an upstream mfa', async () => {
		const harness = social({ secondFactor: true, federatedAmr: mapping });
		const { user } = await harness.auth.signUp({ ...ada, password });
		await harness.auth.verifyEmail.proveFirst(user);
		const enrolment = await harness.auth.secondFactor.enroll(user);
		await harness.auth.secondFactor.activate(
			user,
			codeAt(fromBase32(enrolment.secret), stepAt(harness.clock.now())),
		);
		const result = await signInThrough(harness, {
			...adaGoogle,
			acr: 'urn:example:mfa',
		});
		expect(result.status).toBe('secondFactor');
	});
});
