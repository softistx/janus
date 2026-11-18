import { describe, expect, it } from 'bun:test';
import * as z from 'zod';
import { bearer, hasher } from '../../../test/auth';
import { answer, fakeVerifier } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { key } from '../../../test/second-factor';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { codeAt, fromBase32, stepAt } from '../totp';

const member = z.strictObject({ email: z.email(), name: z.string() });
const ada = { email: 'ada@example.test', name: 'Ada' };

/** A passwordless type (its identifier is an e-mail) in an instance with a second factor and passkeys. */
function passwordless() {
	const clock = fixedClock(Date.UTC(2026, 8, 26));
	const { verifier } = fakeVerifier();
	const auth = janus({
		user: member,
		store: createMemoryStores(),
		hasher,
		clock,
		secondFactor: { issuer: 'Clinic', keys: [{ id: 'k1', key: key(1) }] },
		passkeys: {
			rpId: 'example.test',
			rpName: 'Clinic',
			origins: ['https://app.example.test'],
			verifier,
			firstFactor: true,
		},
	});
	const codeOf = (secret: string) =>
		codeAt(fromBase32(secret), stepAt(clock.now()));
	const viaCode = async () => {
		const issued = await auth.signInCode.request(ada.email);
		if (issued === null) throw new Error('expected a code');
		return auth.signInCode.confirm(issued.challenge, issued.code);
	};
	const viaLink = async () => {
		const issued = await auth.magicLink.request(ada.email);
		if (issued === null) throw new Error('expected a link');
		return auth.magicLink.confirm(issued.token);
	};
	return { auth, clock, codeOf, viaCode, viaLink, verifier };
}

/** Ada signed in once by code (her e-mail is proved), then with an active factor. */
async function withFactor(context: ReturnType<typeof passwordless>) {
	const { auth, codeOf, clock } = context;
	await auth.create(ada);
	const first = await context.viaCode();
	if (first.status !== 'signedIn') throw new Error('expected a session');
	const { secret, uri } = await auth.secondFactor.enroll(first.user);
	const { recoveryCodes } = await auth.secondFactor.activate(
		first.user,
		codeOf(secret),
	);
	clock.advance(30_000);
	return { user: first.user, secret, uri, recoveryCodes };
}

describe('a second factor on a passwordless type whose identifier is an e-mail', () => {
	it('enrolls with the e-mail as the account name', async () => {
		const context = passwordless();
		await context.auth.create(ada);
		const first = await context.viaCode();
		if (first.status !== 'signedIn') throw new Error('expected a session');

		const { uri } = await context.auth.secondFactor.enroll(first.user);

		expect(uri).toContain(encodeURIComponent(ada.email));
	});

	it('asks the second factor after a sign-in code, and a recovery code answers it', async () => {
		const context = passwordless();
		const { auth, codeOf } = context;
		const { user, secret, recoveryCodes } = await withFactor(context);

		const challenge = await context.viaCode();
		if (challenge.status !== 'secondFactor') throw new Error('expected one');
		const signed = await auth.secondFactor.confirm(
			challenge.challenge,
			codeOf(secret),
		);
		expect(signed.user.id).toBe(user.id);
		expect(await auth.authenticate(bearer(signed.token))).not.toBeNull();

		context.clock.advance(30_000);
		const again = await context.viaCode();
		if (again.status !== 'secondFactor') throw new Error('expected one');
		const recovered = await auth.secondFactor.recover(
			again.challenge,
			recoveryCodes[0] as string,
		);
		expect(recovered.recoveryCodesLeft).toBe(9);
		expect(await auth.secondFactor.recoveryCodesLeft(user)).toBe(9);
	});

	it('asks it after a magic link', async () => {
		const context = passwordless();
		await withFactor(context);

		expect((await context.viaLink()).status).toBe('secondFactor');
	});

	it('asks it of signInProven, regenerates codes and disables', async () => {
		const context = passwordless();
		const { auth, codeOf } = context;
		const { secret, user } = await withFactor(context);

		expect((await auth.signInProven(user)).status).toBe('secondFactor');
		const fresh = await auth.secondFactor.regenerateRecoveryCodes(
			user,
			codeOf(secret),
		);
		expect(fresh.recoveryCodes).toHaveLength(10);
		const off = await auth.secondFactor.disable(user);
		expect(off.hasSecondFactor).toBe(false);
		expect((await context.viaCode()).status).toBe('signedIn');
	});

	it('does not ask it of a passkey first-factor sign-in with user verification', async () => {
		const context = passwordless();
		const { auth } = context;
		await auth.create(ada);
		const first = await context.viaCode();
		if (first.status !== 'signedIn') throw new Error('expected a session');
		const current = await auth.authenticate(bearer(first.token));
		if (current === null) throw new Error('expected a session');
		const { challenge } = await auth.passkeys.registrationOptions(first.user);
		await auth.passkeys.register(current, {
			challenge,
			response: answer(challenge, 'cred-1'),
			name: 'Laptop',
		});
		const { secret } = await auth.secondFactor.enroll(first.user);
		await auth.secondFactor.activate(first.user, context.codeOf(secret));
		const handle = Buffer.from(first.user.id, 'utf8').toString('base64url');

		const asked = await auth.passkeys.signInOptions();
		const signed = await auth.passkeys.signIn(asked.challenge, {
			id: 'cred-1',
			challenge: String(asked.options['challenge']),
			response: { userHandle: handle },
		});

		expect(signed.status).toBe('signedIn');
	});

	it('refuses a user whose e-mail is not proved', async () => {
		const context = passwordless();
		const user = await context.auth.create(ada);

		expect(
			await rejection(context.auth.secondFactor.enroll(user)),
		).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
	});
});
