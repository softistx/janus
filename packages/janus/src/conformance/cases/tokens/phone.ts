import { equal } from '../../assert';
import { at, tokenRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'tokens';

/**
 * A sign-in code sent to a phone: a `signInCode` token whose `address` is a
 * number in E.164 and, for a number that signs up on its first code, whose
 * `userId` is a keyed hash and no user id. Both are kept verbatim, counted
 * and spent by that holder like any other.
 */
export const tokenPhoneCases: readonly ConformanceCase[] = [
	{
		id: 'tokens.phoneAddress',
		group,
		name: 'keeps a sign-in code sent to a phone — an E.164 address and a holder that is no user id — and spends it by that holder',
		async run({ stores }) {
			const userId = 'pZ3mQ9vK2xR7tL1wN8cB4dF6gH0jS5aE-yU_iO2pV3k';
			const code = tokenRecord({
				kind: 'signInCode',
				userId,
				address: '+237600000001',
				codeHash: 'c'.repeat(64),
			});
			await stores.tokens.insertToken(code);

			equal(
				await stores.tokens.countAttempt(code.tokenHash, 'signInCode'),
				{ ...code, attempts: 1 },
				'countAttempt of a phone code should answer it as written, one attempt counted',
			);
			const now = at('2026-02-01T00:00:00.000Z');
			equal(
				await stores.tokens.spendUserTokens(userId, 'signInCode', now),
				1,
				'spendUserTokens by the holder of a phone code',
			);
		},
	},
];
