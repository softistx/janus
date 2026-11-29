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
	amr: { otp: ['otp'] },
} as const;

/** A user with an active authenticator app, not yet linked to google. */
async function member(options: Parameters<typeof social>[0]) {
	const harness = social({ secondFactor: true, ...options });
	const { user } = await harness.auth.signUp({ ...ada, password });
	await harness.auth.verifyEmail.proveFirst(user);
	const enrolment = await harness.auth.secondFactor.enroll(user);
	await harness.auth.secondFactor.activate(
		user,
		codeAt(fromBase32(enrolment.secret), stepAt(harness.clock.now())),
	);
	return harness;
}

/**
 * Signs that user in through google with `evidence`, the second time: the first
 * sign-in links the account (and meets the challenge whatever it proves).
 */
async function signIn(
	options: Parameters<typeof social>[0],
	evidence: { acr?: string; amr?: string[] },
) {
	const harness = await member(options);
	const first = await signInThrough(harness, { ...adaGoogle, ...evidence });
	expect(first.status).toBe('secondFactor');
	return signInThrough(harness, { ...adaGoogle, ...evidence });
}

const MFA = { acr: 'urn:example:mfa' };

describe('social.complete: satisfiesSecondFactor', () => {
	it('signs a user with an active second factor in, with no challenge, on an mfa the provider vouched for', async () => {
		const result = await signIn(
			{ federatedAmr: mapping, satisfiesSecondFactor: true },
			MFA,
		);
		expect(result.status).toBe('signedIn');
		if (result.status !== 'signedIn') return;
		expect(result.session.amr).toEqual(['fed', 'mfa']);
		expect('existing' in result).toBe(false);
	});

	it('always challenges the first link by e-mail, even on a provider mfa', async () => {
		const harness = await member({
			federatedAmr: mapping,
			satisfiesSecondFactor: true,
		});
		const first = await signInThrough(harness, { ...adaGoogle, ...MFA });
		expect(first.status).toBe('secondFactor');
	});

	it('is off by default: the same mfa still meets the challenge', async () => {
		for (const satisfiesSecondFactor of [undefined, false]) {
			const result = await signIn(
				{
					federatedAmr: mapping,
					...(satisfiesSecondFactor === undefined
						? {}
						: { satisfiesSecondFactor }),
				},
				MFA,
			);
			expect(result.status).toBe('secondFactor');
		}
	});

	it('still challenges when the session is not multi-factor', async () => {
		for (const evidence of [{ amr: ['otp'] }, {}, { acr: 'unmapped' }]) {
			const result = await signIn(
				{ federatedAmr: mapping, satisfiesSecondFactor: true },
				evidence,
			);
			expect(result.status).toBe('secondFactor');
		}
	});

	it('never applies without a federatedAmr mapping', async () => {
		const result = await signIn({ satisfiesSecondFactor: true }, MFA);
		expect(result.status).toBe('secondFactor');
	});

	it('refuses a value that is not a boolean', () => {
		expect(() => social({ satisfiesSecondFactor: 'yes' as never })).toThrow(
			'satisfiesSecondFactor must be a boolean',
		);
	});
});
