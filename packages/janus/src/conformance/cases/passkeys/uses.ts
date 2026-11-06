import { mintId } from '../../../ids/id';
import { equal, isNull, ok } from '../../assert';
import { passkeyRecord, passkeysOf } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'passkeys';
const needs = 'passkeys';

const usedAt = new Date('2026-03-01T08:09:10.111Z');

/** Recording a use is conditional on the counter, so a replayed assertion cannot pass twice. */
export const passkeyUseCases: readonly ConformanceCase[] = [
	{
		id: 'passkeys.useConditional',
		group,
		needs,
		name: 'records a use only if the counter is still ifCounter: the updated record is answered, a stale counter is null and writes nothing',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const record = passkeyRecord({ counter: 4, backedUp: false });
			await passkeys.insertPasskey(record);
			const { userId, credentialId } = record;

			const updated = await passkeys.recordPasskeyUse(
				userId,
				credentialId,
				{ counter: 7, backedUp: true, lastUsedAt: usedAt },
				4,
			);
			const expected = {
				...record,
				counter: 7,
				backedUp: true,
				lastUsedAt: usedAt,
			};
			equal(
				updated,
				expected,
				'recordPasskeyUse with the matching counter should answer the updated record',
			);
			equal(
				await passkeys.findPasskey(credentialId),
				expected,
				'recordPasskeyUse should have written counter, backedUp and lastUsedAt, and nothing else',
			);

			isNull(
				await passkeys.recordPasskeyUse(
					userId,
					credentialId,
					{ counter: 9, backedUp: false, lastUsedAt: new Date(0) },
					4,
				),
				'recordPasskeyUse with a counter that no longer matches',
			);
			equal(
				await passkeys.findPasskey(credentialId),
				expected,
				'recordPasskeyUse with a stale counter should write nothing',
			);
		},
	},
	{
		id: 'passkeys.useOwnerAndUnknown',
		group,
		needs,
		name: 'answers null, and writes nothing, for a use by another user or of an unknown credential',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const record = passkeyRecord({ counter: 2 });
			await passkeys.insertPasskey(record);
			const use = { counter: 3, backedUp: false, lastUsedAt: usedAt };

			isNull(
				await passkeys.recordPasskeyUse(mintId(), record.credentialId, use, 2),
				'recordPasskeyUse by another user',
			);
			isNull(
				await passkeys.recordPasskeyUse(
					record.userId,
					`${record.credentialId}-unknown`,
					use,
					2,
				),
				'recordPasskeyUse of an unknown credential',
			);
			equal(
				await passkeys.findPasskey(record.credentialId),
				record,
				'a refused recordPasskeyUse should leave the passkey whole',
			);
		},
	},
	{
		id: 'passkeys.useConcurrent',
		group,
		needs,
		name: 'lets one of twenty concurrent uses that read the same counter pass, and answers null to the others',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const record = passkeyRecord({ counter: 10 });
			await passkeys.insertPasskey(record);

			const answers = await Promise.all(
				Array.from({ length: 20 }, (_, index) =>
					passkeys.recordPasskeyUse(
						record.userId,
						record.credentialId,
						{
							counter: 11 + index,
							backedUp: false,
							lastUsedAt: usedAt,
						},
						10,
					),
				),
			);

			const winners = answers.filter((answer) => answer !== null);
			equal(
				winners.length,
				1,
				'exactly one concurrent recordPasskeyUse should pass: a conditional write, never a read then a write',
			);
			const stored = await passkeys.findPasskey(record.credentialId);
			ok(
				stored !== null && stored.counter === winners[0]?.counter,
				'the stored counter should be the winner’s',
			);
		},
	},
];
