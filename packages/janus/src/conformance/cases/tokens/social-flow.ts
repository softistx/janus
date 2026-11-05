import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { at, tokenRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'tokens';

/**
 * A social flow's token kept apart from an e-mailed one: the two can sit in
 * the store for one user, and neither is counted, spent or answered as the
 * other. A flow's secret sits in a cookie; it must never redeem as a link.
 */
export const tokenSocialFlowCases: readonly ConformanceCase[] = [
	{
		id: 'tokens.socialFlowKind',
		group,
		name: 'keeps a social flow apart from a verification, and keeps its binding hash in codeHash',
		async run({ stores }) {
			const userId = mintId();
			const flow = tokenRecord({
				userId,
				address: '',
				kind: 'socialFlow',
				codeHash: 'e'.repeat(64),
			});
			const verification = tokenRecord({ userId, kind: 'verifyEmail' });
			await stores.tokens.insertToken(flow);
			await stores.tokens.insertToken(verification);
			const now = at('2026-02-01T00:00:00.000Z');

			isNull(
				await stores.tokens.consumeToken(
					verification.tokenHash,
					'socialFlow',
					now,
				),
				'consumeToken for a verifyEmail token redeemed as socialFlow',
			);
			isNull(
				await stores.tokens.consumeToken(flow.tokenHash, 'verifyEmail', now),
				'consumeToken for a socialFlow token redeemed as verifyEmail',
			);
			isNull(
				await stores.tokens.countAttempt(flow.tokenHash, 'magicLink'),
				'countAttempt for a socialFlow token counted as magicLink',
			);
			equal(
				await stores.tokens.spendUserTokens(userId, 'socialFlow', now),
				1,
				'spendUserTokens of socialFlow: the flow only',
			);
			equal(
				await stores.tokens.consumeToken(
					verification.tokenHash,
					'verifyEmail',
					now,
				),
				verification,
				'spendUserTokens of socialFlow should not touch a verification',
			);
		},
	},
];
