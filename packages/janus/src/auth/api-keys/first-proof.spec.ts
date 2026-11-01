import { describe, expect, it } from 'bun:test';
import { ada } from '../../../test/auth';
import { mintId } from '../../ids/id';
import { DAY, setup, signedIn } from './api-keys.fixtures';

/**
 * A key the squatter's password made: `create` refuses an unverified user
 * now, so it is written to the store as an older version would have.
 */
async function squatterKey(context: Context, userId: string) {
	const now = context.clock.now();
	await context.keys.insertApiKey({
		id: mintId(),
		userId,
		name: 'squatted',
		secretHash: 'a'.repeat(64),
		createdAt: now,
		expiresAt: new Date(now.getTime() + 30 * DAY),
		lastUsedAt: null,
		revokedAt: null,
	});
}

type Context = ReturnType<typeof setup>;

/** The three ways an address is proved for the first time, each to its end. */
const proofs = {
	async signInCode({ auth }: Context, _user: { id: string }) {
		const issued = await auth.signInCode.request(ada.email);
		await auth.signInCode.confirm(issued?.challenge ?? '', issued?.code ?? '');
	},
	async magicLink({ auth }: Context, _user: { id: string }) {
		const issued = await auth.magicLink.request(ada.email);
		await auth.magicLink.confirm(issued?.token ?? '');
	},
	async 'verifyEmail.confirm'({ auth }: Context, user: { id: string }) {
		const link = await auth.verifyEmail.send(user);
		await auth.verifyEmail.confirm(link.token, { firstProof: true });
	},
	async 'verifyEmail.proveFirst'({ auth }: Context, user: { id: string }) {
		await auth.verifyEmail.proveFirst(user.id);
	},
};

for (const [name, prove] of Object.entries(proofs)) {
	describe(`${name}, on an e-mail never proved, and API keys`, () => {
		it('revokes the keys the squatter made with the password', async () => {
			const context = setup();
			const { user } = await signedIn(context, { verified: false });
			await squatterKey(context, user.id);

			await prove(context, user);

			const { items } = await context.auth.apiKeys.list(user);
			expect(items).toHaveLength(1);
			expect(items.every((key) => key.revokedAt !== null)).toBe(true);
		});
	});
}

describe('resetPassword.confirm on an e-mail never proved, and API keys', () => {
	it('revokes the keys even with revokeOnPasswordReset: false', async () => {
		const context = setup({ revokeOnPasswordReset: false });
		const { user } = await signedIn(context, { verified: false });
		await squatterKey(context, user.id);
		const link = await context.auth.resetPassword.request(ada.email);

		await context.auth.resetPassword.confirm(
			link?.token ?? '',
			'brand new password',
		);

		const { items } = await context.auth.apiKeys.list(user);
		expect(items.every((key) => key.revokedAt !== null)).toBe(true);
	});
});
