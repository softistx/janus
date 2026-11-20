import { equal, isNull } from '../../assert';
import { at, tokenRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'tokens';

/** `findToken`: a read that counts nothing and spends nothing. */
export const tokenFindCases: readonly ConformanceCase[] = [
	{
		id: 'tokens.findToken',
		group,
		name: 'reads a token as it is, counting nothing and spending nothing, a spent one included',
		needs: 'findToken',
		async run({ stores }) {
			const found = stores.tokens.findToken;
			if (found === undefined) throw new Error('findToken should be present');
			const find = found.bind(stores.tokens);
			const record = tokenRecord({ kind: 'secondFactor' });
			const spent = tokenRecord({
				kind: 'secondFactor',
				spentAt: at('2026-01-02T00:00:00.000Z'),
				attempts: 3,
			});
			for (const each of [record, spent]) {
				await stores.tokens.insertToken(each);
			}

			for (let call = 0; call < 2; call += 1) {
				equal(
					await find(record.tokenHash, 'secondFactor'),
					record,
					'findToken should answer the token as written, attempts still 0, on every call',
				);
			}
			equal(
				await find(spent.tokenHash, 'secondFactor'),
				spent,
				'findToken should answer a spent token as it is',
			);
			isNull(
				await find(record.tokenHash, 'signInCode'),
				'findToken for another kind',
			);
			isNull(
				await find('0'.repeat(64), 'secondFactor'),
				'findToken for an unknown hash',
			);
			equal(
				await stores.tokens.consumeToken(
					record.tokenHash,
					'secondFactor',
					at('2026-02-01T00:00:00.000Z'),
				),
				record,
				'findToken should have written nothing: consumeToken still answers it unspent, attempts 0',
			);
		},
	},
];
