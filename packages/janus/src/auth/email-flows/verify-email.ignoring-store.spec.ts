import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const Account = z.strictObject({ email: z.email(), name: z.string() });
const PASSWORD = 'a long password';

/** A custom store whose `consumeToken` ignores the fourth argument. */
function ignoringUserId() {
	const store = createMemoryStores();
	return {
		...store,
		tokens: {
			...store.tokens,
			consumeToken: (
				hash: string,
				kind: Parameters<typeof store.tokens.consumeToken>[1],
				at: Date,
			) => store.tokens.consumeToken(hash, kind, at),
		},
	};
}

describe('verifyEmail.confirm bound to a user, on a store ignoring userId', () => {
	it('fails closed: the wrong account is never verified, nothing is written', async () => {
		const warnings: unknown[] = [];
		const onWarning = (warning: Error) => void warnings.push(warning);
		process.on('warning', onWarning);
		const auth = janus({
			users: { admin: { schema: Account, password: { login: 'email' } } },
			store: ignoringUserId(),
			hasher,
			clock: fixedClock(Date.UTC(2026, 8, 26)),
		});
		const { user: ada } = await auth.admin.signUp({
			email: 'ada@example.test',
			name: 'Ada',
			password: PASSWORD,
		});
		const { user: squatter } = await auth.admin.signUp({
			email: 'squatter@example.test',
			name: 'Sq',
			password: PASSWORD,
		});
		const sent = await auth.admin.verifyEmail.send(ada);

		for (let attempt = 0; attempt < 2; attempt += 1) {
			const error = await rejection(
				auth.verifyEmail.confirm(sent.token, { user: squatter }),
			);
			expect(error).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		}
		await Bun.sleep(0);
		process.off('warning', onWarning);

		expect((await auth.admin.get(ada.id)).emailVerified).toBe(false);
		expect((await auth.admin.get(squatter.id)).emailVerified).toBe(false);
		// Reported once per store, not once per call.
		expect(
			warnings.filter(
				(w) =>
					(w as { code?: string }).code === 'JANUS_TOKEN_STORE_IGNORES_USER_ID',
			),
		).toHaveLength(1);
	});
});
