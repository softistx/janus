import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { StoreFailure } from '../../errors/janus-error';
import { createMemoryStores } from '../port/memory';
import { invite, setup } from './invitations.fixtures';

describe('invitations.accept: a failure releases the claim', () => {
	it('sets the password on the retry when setPassword failed after the e-mail was proved', async () => {
		const stores = createMemoryStores();
		let failures = 1;
		const users = {
			...stores.users,
			updateUser: async (
				...args: Parameters<typeof stores.users.updateUser>
			) => {
				const patch = args[1] as { password?: unknown };
				if (patch.password != null && failures > 0) {
					failures -= 1;
					throw new StoreFailure('down', { operation: 'updateUser' });
				}
				return stores.users.updateUser(...args);
			},
		};
		const { auth, store } = setup({ stores: { ...stores, users } });
		const issued = await auth.invitations.issue(invite('a@example.com'));

		await rejection(auth.invitations.accept({ code: issued.code, password }));
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
		// The user is proved and holds no password: the state a retry must repair.
		const stranded = await auth.findByLogin('a@example.com');
		expect(stranded?.emailVerified).toBe(true);
		expect(stranded?.hasPassword).toBe(false);

		const result = await auth.invitations.accept({
			code: issued.code,
			password,
		});

		expect(result.status).toBe('signedIn');
		expect(
			(await auth.signIn({ email: 'a@example.com', password })).status,
		).toBe('signedIn');
	});
});
