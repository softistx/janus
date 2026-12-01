import { equal } from '../assert';
import { at, codeOf, hashOf, JKT } from '../fixtures';
import type { OAuthStoreCase } from '../types';

const group = 'codes';

export const codeCases: readonly OAuthStoreCase[] = [
	{
		id: 'codes.consume',
		group,
		name: 'spends a code once and answers it as stored',
		async run({ store }) {
			const code = codeOf();
			await store.insertOAuthCode(code);
			equal(
				await store.consumeOAuthCode(code.codeHash, at(0)),
				{ status: 'consumed', code },
				'consumeOAuthCode answers the code as written, not yet consumed',
			);
		},
	},
	{
		id: 'codes.replay',
		group,
		name: 'answers replayed, with the record, for a code already spent',
		async run({ store }) {
			const code = codeOf();
			await store.insertOAuthCode(code);
			await store.consumeOAuthCode(code.codeHash, at(0));
			equal(
				await store.consumeOAuthCode(code.codeHash, at(1_000)),
				{ status: 'replayed', code: { ...code, consumedAt: at(0) } },
				'second consumeOAuthCode carries the grant to revoke and when it was spent',
			);
		},
	},
	{
		id: 'codes.replayAfterLapse',
		group,
		name: 'still answers replayed for a spent code that has since lapsed',
		async run({ store }) {
			const code = codeOf({ expiresAt: at(60_000) });
			await store.insertOAuthCode(code);
			await store.consumeOAuthCode(code.codeHash, at(0));
			equal(
				(await store.consumeOAuthCode(code.codeHash, at(120_000))).status,
				'replayed',
				'consumeOAuthCode of a spent code after its expiry',
			);
		},
	},
	{
		id: 'codes.concurrent',
		group,
		name: 'answers consumed to exactly one of concurrent spends, replayed to the rest',
		async run({ store }) {
			const code = codeOf();
			await store.insertOAuthCode(code);
			const answers = await Promise.all(
				Array.from({ length: 8 }, () =>
					store.consumeOAuthCode(code.codeHash, at(0)),
				),
			);
			equal(
				answers.filter((one) => one.status === 'consumed').length,
				1,
				'how many of 8 concurrent spends answered consumed',
			);
			equal(
				answers.filter((one) => one.status === 'replayed').length,
				7,
				'how many of 8 concurrent spends answered replayed',
			);
		},
	},
	{
		id: 'codes.lapsed',
		group,
		name: 'answers absent for a code that lapsed unspent, at the instant it lapses included',
		async run({ store }) {
			const code = codeOf({ expiresAt: at(60_000) });
			await store.insertOAuthCode(code);
			equal(
				await store.consumeOAuthCode(code.codeHash, at(60_000)),
				{ status: 'absent' },
				'consumeOAuthCode at expiresAt',
			);
		},
	},
	{
		id: 'codes.absent',
		group,
		name: 'answers absent for a hash no code has',
		async run({ store }) {
			equal(
				await store.consumeOAuthCode(hashOf('nobody'), at(0)),
				{ status: 'absent' },
				'consumeOAuthCode of a stranger',
			);
		},
	},
	{
		id: 'codes.insertIdempotent',
		group,
		name: 'writes nothing when a code with this hash exists',
		async run({ store }) {
			const code = codeOf();
			await store.insertOAuthCode(code);
			await store.insertOAuthCode(
				codeOf({ resource: 'https://other.example' }),
			);
			equal(
				await store.consumeOAuthCode(code.codeHash, at(0)),
				{ status: 'consumed', code },
				'insertOAuthCode keeps the first',
			);
		},
	},
	{
		id: 'codes.openIdRoundTrip',
		group,
		name: 'answers nonce, authTime, amr, acr and sid as written, the list in order',
		async run({ store }) {
			const code = codeOf({
				nonce: 'n-0S6_WzA2Mj',
				authTime: at(-5_000),
				amr: ['pwd', 'otp', 'hwk'],
				acr: 'urn:example:mfa',
				sid: 'ses_0S6_WzA2Mj',
			});
			await store.insertOAuthCode(code);
			equal(
				await store.consumeOAuthCode(code.codeHash, at(0)),
				{ status: 'consumed', code },
				'consumeOAuthCode answers the OpenID fields as written',
			);
			equal(
				await store.consumeOAuthCode(code.codeHash, at(1_000)),
				{ status: 'replayed', code: { ...code, consumedAt: at(0) } },
				'a replay still carries them',
			);
		},
	},
	{
		id: 'codes.dpopJktRoundTrip',
		group,
		name: 'answers the DPoP thumbprint of a code as written, on a replay too, and none when it had none',
		async run({ store }) {
			const code = codeOf({ dpopJkt: JKT });
			await store.insertOAuthCode(code);
			equal(
				await store.consumeOAuthCode(code.codeHash, at(0)),
				{ status: 'consumed', code },
				'consumeOAuthCode answers dpopJkt',
			);
			equal(
				await store.consumeOAuthCode(code.codeHash, at(1_000)),
				{ status: 'replayed', code: { ...code, consumedAt: at(0) } },
				'a replay still carries it',
			);
			const plain = codeOf({ codeHash: hashOf('code-plain') });
			await store.insertOAuthCode(plain);
			const taken = await store.consumeOAuthCode(plain.codeHash, at(0));
			equal(
				taken.status === 'consumed' ? taken.code.dpopJkt : 'not consumed',
				undefined,
				'a code without it has none',
			);
		},
	},
];
