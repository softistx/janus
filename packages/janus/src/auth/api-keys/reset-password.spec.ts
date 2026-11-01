import { describe, expect, it } from 'bun:test';
import { ada, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { StoreFailure } from '../../errors/janus-error';
import { createMemoryApiKeys } from '../port/memory';
import { setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';

async function keysAndLink(options: { revokeOnPasswordReset?: boolean }) {
	const context = setup(options);
	const { current, user } = await signedIn(context);
	// An address already proved: only the reset itself ends the keys.
	const proof = await context.auth.verifyEmail.send(user);
	await context.auth.verifyEmail.confirm(proof.token);
	await context.auth.apiKeys.create(current, { name: 'a', lifetime });
	await context.auth.apiKeys.create(current, { name: 'b', lifetime });
	const link = await context.auth.resetPassword.request(ada.email);
	return { context, user, token: link?.token ?? '' };
}

describe('resetPassword.confirm and API keys', () => {
	it('revokes every key of the user by default', async () => {
		const { context, user, token } = await keysAndLink({});

		await context.auth.resetPassword.confirm(token, 'brand new password');

		const { items } = await context.auth.apiKeys.list(user);
		expect(items).toHaveLength(2);
		expect(items.every((key) => key.revokedAt !== null)).toBe(true);
	});

	it('leaves them with revokeOnPasswordReset: false', async () => {
		const { context, user, token } = await keysAndLink({
			revokeOnPasswordReset: false,
		});

		await context.auth.resetPassword.confirm(token, 'brand new password');

		const { items } = await context.auth.apiKeys.list(user);
		expect(items.every((key) => key.revokedAt === null)).toBe(true);
	});

	it('is left alone by changePassword and signOutEverywhere', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		await context.auth.apiKeys.create(current, { name: 'a', lifetime });

		await context.auth.changePassword(user, {
			current: password,
			next: 'brand new password',
		});
		await context.auth.signOutEverywhere(user);

		const { items } = await context.auth.apiKeys.list(user);
		expect(items.map((key) => key.revokedAt)).toEqual([null]);
	});

	it('still ends the sessions when the key store is down, and says so', async () => {
		const memory = createMemoryApiKeys();
		let failing = false;
		const keys = {
			...memory,
			async revokeUserApiKeys(
				...args: Parameters<typeof memory.revokeUserApiKeys>
			) {
				if (failing) throw new StoreFailure('down');
				return memory.revokeUserApiKeys(...args);
			},
		};
		const context = setup({ keys });
		const { current, user } = await signedIn(context);
		await context.auth.apiKeys.create(current, { name: 'a', lifetime });
		const link = await context.auth.resetPassword.request(ada.email);

		failing = true;
		const refusal = await rejection(
			context.auth.resetPassword.confirm(
				link?.token ?? '',
				'brand new password',
			),
		);

		expect(refusal).toBeInstanceOf(StoreFailure);
		// The link is spent, so a retry could not finish the job: the session
		// of the old password is gone whatever the key store did.
		expect(
			await context.auth.authenticate({
				authorization: `Bearer ${current.token}`,
			}),
		).toBeNull();
		failing = false;
		const { items } = await context.auth.apiKeys.list(user);
		expect(items.map((key) => key.revokedAt === null)).toEqual([true]);
	});
});
