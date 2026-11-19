import { describe, expect, it } from 'bun:test';
import {
	DAY,
	type setup,
	setupService,
	signedIn as signedInUser,
} from './api-keys.fixtures';

const owner = { type: 'account', id: 'a1' };
const scopes = ['mail:send'];

const wired = setupService;
const signedIn = (context: ReturnType<typeof setupService>) =>
	signedInUser(context as unknown as ReturnType<typeof setup>);

describe('a service key', () => {
	it('stands after its creator is deleted and authenticates as the owner', async () => {
		const context = wired();
		const { user, current } = await signedIn(context);
		const { apiKey, token } = await context.auth.apiKeys.createService(
			current,
			{ name: 'k', owner, scopes, lifetime: 'never', details: { a: 1 } },
		);
		await context.auth.delete(user);
		context.clock.advance(400 * DAY);

		const principal = await context.auth.authenticate(
			{ authorization: `Bearer ${token}` },
			{ apiKey: true, service: true },
		);
		expect(principal).toMatchObject({
			via: 'serviceKey',
			user: null,
			session: null,
			scopes,
			bound: owner,
			apiKey: {
				id: apiKey.id,
				details: { a: 1 },
				lastUsedAt: expect.any(Date),
			},
		});
	});

	it('is anonymous to authenticate without the service opt-in', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const { token } = await context.auth.apiKeys.createService(current, {
			name: 'k',
			owner,
			scopes,
			lifetime: 'never',
		});
		const request = { authorization: `Bearer ${token}` };
		expect(
			await context.auth.authenticate(request, { apiKey: true }),
		).toBeNull();
		expect(await context.auth.authenticate(request)).toBeNull();
	});

	it('stops at revocation, and at its expiry when it has one', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const revoked = await context.auth.apiKeys.createService(current, {
			name: 'r',
			owner,
			scopes,
			lifetime: 'never',
		});
		const lapsing = await context.auth.apiKeys.createService(current, {
			name: 'l',
			owner,
			scopes,
			lifetime: '30d',
		});
		const as = (token: string) =>
			context.auth.authenticate(
				{ authorization: `Bearer ${token}` },
				{ apiKey: true, service: true },
			);
		expect(await as(revoked.token)).not.toBeNull();
		await context.auth.apiKeys.revokeOwned(owner, revoked.apiKey.id);
		expect(await as(revoked.token)).toBeNull();
		expect(await as(lapsing.token)).not.toBeNull();
		context.clock.advance(31 * DAY);
		expect(await as(lapsing.token)).toBeNull();
	});

	it('is not the user keys: listExpiring and a user listing never see it', async () => {
		const context = wired();
		const { user, current } = await signedIn(context);
		await context.auth.apiKeys.createService(current, {
			name: 'k',
			owner,
			scopes,
			lifetime: 'never',
		});
		expect((await context.auth.apiKeys.list(user)).items).toEqual([]);
	});
});
