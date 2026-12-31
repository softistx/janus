import { describe, expect, it } from 'bun:test';
import { hashOAuthSecret } from '../../secrets';
import { asOlderRecords, chainOpened } from '../revoke.chain.fixtures';
import { policyOption, withExchanger } from './grant.fixtures';

const invalidGrant = { code: 'invalid_grant' };

async function exchanging() {
	const env = await chainOpened({ tokenExchange: policyOption() });
	const exchanger = await withExchanger(env);
	const exchanged = async (subject: string) =>
		(await exchanger.exchange(subject)).access_token;
	return { ...env, exchanged };
}

describe('token exchange and revocation chains', () => {
	it('an exchanged token is of its subject chain, and goes with it', async () => {
		const env = await exchanging();
		const first = await env.signIn();
		const second = await env.signIn();
		const acting = await env.exchanged(first.access_token);
		const other = await env.exchanged(second.access_token);
		expect((await env.accessRecord(acting))?.chainId).toBe(
			(await env.accessRecord(first.access_token))?.chainId as string,
		);
		await env.revoke(first.refresh_token);
		expect((await env.accessRecord(acting))?.revokedAt).not.toBeNull();
		expect((await env.accessRecord(other))?.revokedAt).toBeNull();
		expect(await env.works(second.access_token)).toBe(true);
	});

	it('a subject older than chains gives a token older than chains', async () => {
		const env = await exchanging();
		const older = await asOlderRecords(env.store, () => env.signIn());
		const acting = await env.exchanged(older.access_token);
		expect(await env.accessRecord(acting)).not.toHaveProperty('chainId');
		await env.revoke(older.refresh_token);
		expect((await env.accessRecord(acting))?.revokedAt).not.toBeNull();
	});

	it('a chain revoked while the token is stored leaves nothing live', async () => {
		const env = await exchanging();
		const other = await env.signIn();
		const first = await env.signIn();
		const { insertAccessToken } = env.store;
		let stored: string | undefined;
		env.store.insertAccessToken = async (token) => {
			// The whole sweep runs before the write: only the re-read can see it.
			await env.revoke(first.refresh_token);
			stored = token.tokenHash;
			return insertAccessToken.call(env.store, token);
		};
		await expect(env.exchanged(first.access_token)).rejects.toMatchObject(
			invalidGrant,
		);
		expect(
			(await env.store.findAccessToken(stored as string))?.revokedAt,
		).not.toBeNull();
		expect(await env.works(other.access_token)).toBe(true);
	});

	it('a subject access token revoked alone while exchanged ends that token, not the chain', async () => {
		const env = await exchanging();
		const first = await env.signIn();
		const { insertAccessToken } = env.store;
		let stored: string | undefined;
		env.store.insertAccessToken = async (token) => {
			await env.store.revokeAccessToken(
				hashOAuthSecret(first.access_token),
				env.clock.now(),
			);
			stored = token.tokenHash;
			return insertAccessToken.call(env.store, token);
		};
		await expect(env.exchanged(first.access_token)).rejects.toMatchObject(
			invalidGrant,
		);
		env.store.insertAccessToken = insertAccessToken;
		expect(
			(await env.store.findAccessToken(stored as string))?.revokedAt,
		).not.toBeNull();
		await expect(env.refresh(first.refresh_token)).resolves.toBeDefined();
	});
});
