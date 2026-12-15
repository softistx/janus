import { describe, expect, it } from 'bun:test';
import { ada, password } from '../../../test/auth';
import { assertion } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { newAda, oldAda, world } from './copy-credentials.fixtures';
import {
	everything,
	googleSignIn,
	handleOf,
	run,
	stored,
	withoutPassword,
} from './copy-credentials.helpers.fixtures';

/** A world where the new instance takes a passkey alone, as a merge usually targets. */
const merge = async (neoOptions: { firstFactor?: boolean } = {}) => {
	const w = world({ neo: { firstFactor: true, ...neoOptions } });
	const from = await oldAda(w.old);
	const to = await newAda(w.neo);
	await withoutPassword(w.neo, to.user.id);
	return { ...w, from, to };
};

describe('copyCredentials: the target signs in with each copied credential', () => {
	it('reports each kind as copied, and the recovery codes as reset', async () => {
		const w = await merge();

		const report = await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		expect(report).toEqual({
			password: 'copied',
			secondFactor: 'copied',
			recoveryCodesReset: true,
			passkeys: { copied: 1, skipped: 0, held: 0, conflicts: 0 },
			socialLinks: { copied: 1, skipped: 0 },
		});
	});

	it('the old password and the old authenticator app sign the target in', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		const first = await w.neo.auth.signIn({ email: ada.email, password });
		expect(first.status).toBe('secondFactor');
		const signedIn = await w.neo.auth.secondFactor.confirm(
			first.challenge,
			w.neo.codeOf(w.from.secret),
		);

		expect(signedIn).toMatchObject({
			status: 'signedIn',
			user: { id: w.to.user.id, hasSecondFactor: true },
		});
	});

	it('seals the secret under the target instance: its key and its user id', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		const before = (await stored(w.old, w.from.user.id))?.secondFactor?.secret;
		const after = (await stored(w.neo, w.to.user.id))?.secondFactor?.secret;

		expect(before).toStartWith('v1.k1.');
		expect(after).toStartWith('v1.n1.');
		expect(after).not.toBe(before);
	});

	it('leaves no recovery code on the target, so an old code is refused there and still works on the source', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);
		const [code = ''] = w.from.recoveryCodes;

		expect(
			(await stored(w.neo, w.to.user.id))?.secondFactor?.recoveryCodes,
		).toEqual([]);
		const first = await w.neo.auth.signIn({ email: ada.email, password });
		expect(
			await rejection(w.neo.auth.secondFactor.recover(first.challenge, code)),
		).toMatchObject({ code: 'CODE_INVALID' });

		const there = await w.old.auth.signIn({ email: ada.email, password });
		const recovered = await w.old.auth.secondFactor.recover(
			there.challenge,
			code,
		);
		expect(recovered).toMatchObject({
			status: 'signedIn',
			recoveryCodesLeft: 9,
		});
	});

	it('the target mints new recovery codes once it has the factor', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		const issued = await w.neo.auth.secondFactor.regenerateRecoveryCodes(
			w.to.user,
			w.neo.codeOf(w.from.secret),
		);

		expect(issued.recoveryCodes).toHaveLength(10);
	});

	it('a passkey of the old instance signs the target in under its old rpId and handle', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		const held = await w.neo.store.passkeys?.findPasskey(w.from.credentialId);
		expect(held).toMatchObject({
			userId: w.to.user.id,
			rpId: 'old.example.test',
			userHandle: handleOf(w.from.user.id),
			publicKey: `key-of-${w.from.credentialId}`,
			counter: 0,
		});
		const { challenge, options } = await w.neo.auth.passkeys.signInOptions({
			rpId: 'old.example.test',
		});
		const signedIn = await w.neo.auth.passkeys.signIn(challenge, {
			...assertion(options, w.from.credentialId),
			response: { userHandle: handleOf(w.from.user.id) },
		});

		expect(signedIn.user.id).toBe(w.to.user.id);
		expect(w.neo.calls.assertions.at(-1)?.rp.rpId).toBe('old.example.test');
	});

	it('a passkey asserting the target id as its handle is refused: the handle is the old one', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		const { challenge, options } = await w.neo.auth.passkeys.signInOptions({
			rpId: 'old.example.test',
		});
		const refusal = await rejection(
			w.neo.auth.passkeys.signIn(challenge, {
				...assertion(options, w.from.credentialId),
				response: { userHandle: handleOf(w.to.user.id) },
			}),
		);

		expect(refusal).toMatchObject({ code: 'CREDENTIALS_INVALID' });
	});

	it('keeps the old rpId and handle of a passkey the source itself imported', async () => {
		const w = world({
			old: { legacy: ['ancient.example.test'] },
			neo: {
				firstFactor: true,
				legacy: ['ancient.example.test', 'old.example.test'],
			},
		});
		const from = await oldAda(w.old);
		const held = await w.old.store.passkeys?.findPasskey(from.credentialId);
		if (held === undefined || held === null)
			throw new Error('expected a passkey');
		await w.old.store.passkeys?.deletePasskey(
			from.user.id as never,
			from.credentialId,
		);
		await w.old.store.passkeys?.insertPasskey({
			...held,
			rpId: 'ancient.example.test',
			userHandle: 'ancient-handle',
		});
		const to = await newAda(w.neo);

		await run({ auth: w.old, user: from.user }, { auth: w.neo, user: to.user });

		expect(
			await w.neo.store.passkeys?.findPasskey(from.credentialId),
		).toMatchObject({
			rpId: 'ancient.example.test',
			userHandle: 'ancient-handle',
			userId: to.user.id,
		});
	});

	it('a Google account of the old instance reaches the second factor of the target', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
			{ ...everything, passkeys: false },
		);

		const result = await googleSignIn(w.neo);

		// The factor travelled with the link: the Google account no longer
		// skips the second step on the target.
		expect(result).toMatchObject({
			status: 'secondFactor',
			userId: w.to.user.id,
			methods: ['totp'],
		});
	});

	it('copies, never moves: the source keeps every credential', async () => {
		const w = await merge();
		const before = await stored(w.old, w.from.user.id);
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		expect(await stored(w.old, w.from.user.id)).toEqual(before);
		expect(
			await w.old.store.passkeys?.listUserPasskeys(w.from.user.id as never),
		).toHaveLength(1);
		expect(
			await w.old.store.socialLinks?.listUserSocialLinks(
				w.from.user.id as never,
			),
		).toHaveLength(1);
		const there = await w.old.auth.signIn({ email: ada.email, password });
		expect(there.status).toBe('secondFactor');
	});

	it('takes only what take asks for', async () => {
		const w = await merge();

		const report = await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
			{
				password: false,
				secondFactor: true,
				passkeys: false,
				socialLinks: false,
			},
		);

		expect(report).toEqual({
			password: 'not-taken',
			secondFactor: 'copied',
			recoveryCodesReset: true,
			passkeys: { copied: 0, skipped: 0, held: 0, conflicts: 0 },
			socialLinks: { copied: 0, skipped: 0 },
		});
		expect((await stored(w.neo, w.to.user.id))?.password).toBeNull();
		expect(
			await w.neo.store.passkeys?.listUserPasskeys(w.to.user.id as never),
		).toEqual([]);
		expect(
			await w.neo.store.socialLinks?.listUserSocialLinks(w.to.user.id as never),
		).toEqual([]);
	});
});
