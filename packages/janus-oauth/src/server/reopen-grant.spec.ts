import { describe, expect, it } from 'bun:test';
import { ada, resource, setup } from '../../test/flow';
import { reopenGrant } from './reopen-grant';

describe('reopenGrant', () => {
	it('throws a TypeError for an empty scope list, which would revoke the standing grant', async () => {
		const { store, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const ctx = { store } as never;
		expect(
			reopenGrant(
				ctx,
				user.id,
				{ clientId: 'client-1', resource },
				[],
				undefined,
				new Date(),
			),
		).rejects.toBeInstanceOf(TypeError);
	});
});
