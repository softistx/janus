import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startMongo, type TestServer } from '../test/server';
import { setup } from '../test/undo-server';

/**
 * Revoking one chain while it rotates, over real transactions: whichever of the
 * two wins, the chain ends with nothing live, and another sign-in under the same
 * grant goes on.
 */
const ROUNDS = 20;

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

/** Signs in to the same client again and again, all under one grant. */
async function signingIn(name: string) {
	const env = await setup(server, name);
	const client = await env.store.findClient('client-1');
	if (client === null) throw new Error('the spec client is missing');
	await env.store.upsertClient({
		...client,
		grantTypes: ['authorization_code', 'refresh_token'],
	});
	const signIn = async () => {
		env.tick();
		const { code, grantId } = await env.consent('read');
		const tokens = await env.exchange(code);
		const refreshToken = tokens.refresh_token;
		if (refreshToken === undefined) throw new Error('expected a refresh_token');
		return { grantId, refreshToken, accessToken: tokens.access_token };
	};
	const revoke = (token: string) =>
		env.oauth.revoke({
			token,
			// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
			client_id: 'client-1',
		});
	return { ...env, signIn, revoke };
}

describe('revoking a chain while it rotates', () => {
	for (const presented of ['the token rotating', 'its ancestor'] as const) {
		it(`leaves nothing of the chain live, presented ${presented}`, async () => {
			const env = await signingIn(
				presented === 'its ancestor' ? 'chainAncestor' : 'chainLeaf',
			);
			const other = await env.signIn();

			for (let round = 0; round < ROUNDS; round += 1) {
				const chain = await env.signIn();
				const next = await env.refresh(chain.refreshToken);
				const leaf = next.refresh_token ?? '';

				const [rotation] = await Promise.allSettled([
					env.refresh(leaf),
					env.revoke(presented === 'its ancestor' ? chain.refreshToken : leaf),
				]);

				const tokens = [chain.accessToken, next.access_token];
				if (rotation.status === 'fulfilled') {
					tokens.push(rotation.value.access_token);
					await expect(
						env.refresh(rotation.value.refresh_token ?? ''),
					).rejects.toMatchObject({ code: 'invalid_grant' });
				}
				for (const token of tokens) {
					expect(await env.active(token)).toBe(false);
				}
			}

			expect(await env.active(other.accessToken)).toBe(true);
			expect((await env.store.findGrant(other.grantId))?.revokedAt).toBeNull();
		}, 120_000);
	}
});
