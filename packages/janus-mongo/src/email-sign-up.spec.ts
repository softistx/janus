import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { janus, scryptHasher } from '@softistx/janus';
import { z } from 'zod';
import { startMongo, type TestServer } from '../test/server';
import { createMongoStores, syncMongoStores } from './stores';

/**
 * `signInCode.signUp` and `magicLink.signUp` over a real mongod: nothing on the
 * port is new, so this is what the unique login index has to hold — no user
 * from a request, one from two confirmations at once, and the holder of an
 * address taken meanwhile signed in.
 */

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 120_000);

const email = 'ada@example.test';
const password = 'a long enough password';

async function signUpApp(name: string) {
	const db = server.client.db(name);
	await syncMongoStores(db);
	const auth = janus({
		user: z.object({ email: z.email() }),
		password: { login: 'email' },
		hasher: scryptHasher({ cost: 10 }),
		store: createMongoStores(db),
		signInCode: { live: 'all', signUp: true },
		magicLink: { live: 'all', signUp: true },
	});
	return { auth };
}

function sent<T>(issued: T | null): T {
	if (issued === null) throw new Error('nothing was issued');
	return issued;
}

/** Whether the confirmation created the user, and whose session it opened. */
function outcome(answer: {
	status: string;
	created: boolean;
	user?: { id: string };
}) {
	return { created: answer.created, id: answer.user?.id };
}

describe('sign-up by e-mail over MongoDB', () => {
	it('writes no user at the request', async () => {
		const { auth } = await signUpApp('janusSignUpRequest');

		const code = sent(await auth.signInCode.request(email));
		const link = sent(await auth.magicLink.request(email));

		expect(code.user).toBeNull();
		expect(link.user).toBeNull();
		expect(await auth.findByEmail(email)).toBeNull();
	});

	it('creates one user from a code and a link confirmed at once', async () => {
		const { auth } = await signUpApp('janusSignUpParallel');
		const code = sent(await auth.signInCode.request(email));
		const link = sent(await auth.magicLink.request(email));

		const answers = await Promise.all([
			auth.signInCode.confirm(code.challenge, code.code),
			auth.magicLink.confirm(link.token),
		]);

		const [one, other] = answers.map(outcome);
		expect([one?.created, other?.created].sort()).toEqual([false, true]);
		expect(one?.id).toBe(other?.id as string);
		expect((await auth.findByEmail(email))?.emailVerified).toBe(true);
	});

	it('creates one user from two codes confirmed at once', async () => {
		const { auth } = await signUpApp('janusSignUpCodes');
		const request = async () => sent(await auth.signInCode.request(email));
		const [first, second] = await Promise.all([request(), request()]);

		const answers = await Promise.all([
			auth.signInCode.confirm(first.challenge, first.code),
			auth.signInCode.confirm(second.challenge, second.code),
		]);

		expect(answers.map((answer) => answer.created).sort()).toEqual([
			false,
			true,
		]);
	});

	it('signs in the holder of an address taken meanwhile', async () => {
		const { auth } = await signUpApp('janusSignUpTaken');
		const link = sent(await auth.magicLink.request(email));
		const { user } = await auth.signUp({ email, password });

		const answer = outcome(await auth.magicLink.confirm(link.token));

		expect(answer).toEqual({ created: false, id: user.id });
		// The first proof of the address drops a password nobody proved.
		await expect(auth.signIn({ email, password })).rejects.toMatchObject({
			code: 'CREDENTIALS_INVALID',
		});
	});
});
