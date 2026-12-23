import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { janus, scryptHasher, TokenError } from '@softistx/janus';
import { z } from 'zod';
import { startMongo, type TestServer } from '../test/server';
import { createMongoStores, syncMongoStores } from './stores';

/**
 * `live: 'all'` over a real mongod: nothing on the port is new, so this is the
 * one thing to see — codes and links issued at once all stay, and the sign-in
 * that goes through spends the rest in the store.
 */

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 120_000);

const email = 'ada@example.test';

async function liveApp(name: string) {
	const db = server.client.db(name);
	await syncMongoStores(db);
	const auth = janus({
		user: z.object({ email: z.email() }),
		password: { login: 'email' },
		hasher: scryptHasher({ cost: 10 }),
		store: createMongoStores(db),
		signInCode: { live: 'all' },
		magicLink: { live: 'all' },
	});
	await auth.signUp({ email, password: 'a long enough password' });
	return auth;
}

function sent<T>(issued: T | null): T {
	if (issued === null) throw new Error('nothing was issued');
	return issued;
}

describe("live: 'all' over MongoDB", () => {
	it('keeps codes asked for at once, and spends the rest when one signs in', async () => {
		const auth = await liveApp('janusLiveCodes');
		const request = async () => sent(await auth.signInCode.request(email));

		const [first, second] = await Promise.all([request(), request()]);

		await auth.signInCode.confirm(first.challenge, first.code);
		const refused = auth.signInCode.confirm(second.challenge, second.code);
		await expect(refused).rejects.toBeInstanceOf(TokenError);
		await expect(refused).rejects.toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('keeps links asked for at once, and spends the rest when one signs in', async () => {
		const auth = await liveApp('janusLiveLinks');
		const request = async () => sent(await auth.magicLink.request(email));

		const [first, second] = await Promise.all([request(), request()]);

		await auth.magicLink.confirm(second.token);
		await expect(auth.magicLink.confirm(first.token)).rejects.toMatchObject({
			code: 'TOKEN_SPENT',
		});
	});
});
