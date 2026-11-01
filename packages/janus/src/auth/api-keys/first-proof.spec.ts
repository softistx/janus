import { describe, expect, it } from 'bun:test';
import { ada } from '../../../test/auth';
import { setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';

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
			const { current, user } = await signedIn(context);
			await context.auth.apiKeys.create(current, { name: 'a', lifetime });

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
		const { current, user } = await signedIn(context);
		await context.auth.apiKeys.create(current, { name: 'a', lifetime });
		const link = await context.auth.resetPassword.request(ada.email);

		await context.auth.resetPassword.confirm(
			link?.token ?? '',
			'brand new password',
		);

		const { items } = await context.auth.apiKeys.list(user);
		expect(items.every((key) => key.revokedAt !== null)).toBe(true);
	});
});
