import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { passkeyRecord, passkeysOf } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'passkeys';
const needs = 'passkeys';

/** What a passkey's reads answer: the record verbatim, nothing as `null` or `[]`. */
export const passkeyReadCases: readonly ConformanceCase[] = [
	{
		id: 'passkeys.findRpIdVerbatim',
		group,
		needs,
		name: 'keeps a passkey’s rpId and userHandle, and leaves them absent (not null) when the record has none',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const legacy = passkeyRecord({
				rpId: 'a.example',
				userHandle: 'dTE',
			});
			equal(
				await passkeys.insertPasskey(legacy),
				legacy,
				'insertPasskey should answer the record with its rpId and userHandle',
			);
			equal(
				await passkeys.findPasskey(legacy.credentialId),
				legacy,
				'findPasskey should answer the stored rpId and userHandle verbatim',
			);
			const plain = passkeyRecord();
			await passkeys.insertPasskey(plain);
			const found = await passkeys.findPasskey(plain.credentialId);
			equal(
				found,
				plain,
				'a record written without rpId and userHandle should read back without them',
			);
			equal(
				found !== null && ('rpId' in found || 'userHandle' in found),
				false,
				'an absent rpId or userHandle should stay absent, never null or undefined keys',
			);
			equal(
				(await passkeys.listUserPasskeys(legacy.userId)).map(
					(record) => record.rpId,
				),
				['a.example'],
				'listUserPasskeys should carry the rpId',
			);
		},
	},
	{
		id: 'passkeys.findVerbatim',
		group,
		needs,
		name: 'answers a stored passkey verbatim by its credential id, and null for an unknown one',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const record = passkeyRecord({
				transports: [],
				lastUsedAt: new Date('2126-01-05T10:20:30.456Z'),
				createdAt: new Date('2126-01-04T10:20:30.123Z'),
			});
			equal(
				await passkeys.insertPasskey(record),
				record,
				'insertPasskey should answer the record as written: empty transports kept, dates to the millisecond',
			);

			equal(
				await passkeys.findPasskey(record.credentialId),
				record,
				'findPasskey should answer the stored record verbatim',
			);
			isNull(
				await passkeys.findPasskey(`${record.credentialId}-x`),
				'findPasskey for an unknown credential id',
			);
		},
	},
	{
		id: 'passkeys.bytesRoundTrip',
		group,
		needs,
		name: 'round-trips the public key byte for byte, and compares credential ids case-sensitively',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const tag = mintId();
			const key = 'pQECAyYgASFYIEdA_-Zq0wFfX3k8w1x2yq9uZ7JmAbC-_zZ09';
			const lower = passkeyRecord({
				credentialId: `abc-${tag}`,
				publicKey: key,
			});
			const upper = passkeyRecord({
				credentialId: `ABC-${tag}`,
				publicKey: key.toUpperCase(),
				userId: mintId(),
			});
			const named = passkeyRecord({
				name: 'Clé de Ada 日本 😀',
				publicKey: `${key}${key}`,
			});
			for (const record of [lower, upper, named]) {
				equal(
					await passkeys.insertPasskey(record),
					record,
					`insertPasskey of "${record.credentialId}" should write a credential of its own: case is a difference`,
				);
			}

			for (const record of [lower, upper, named]) {
				equal(
					await passkeys.findPasskey(record.credentialId),
					record,
					`findPasskey of "${record.credentialId}" should answer it as written, public key included`,
				);
			}
		},
	},
	{
		id: 'passkeys.listIsolation',
		group,
		needs,
		name: 'lists one user’s passkeys and only theirs, and an empty list — never null — for a user with none',
		async run({ stores }) {
			const passkeys = passkeysOf(stores);
			const userId = mintId();
			const own = [
				passkeyRecord({ userId, name: 'a' }),
				passkeyRecord({ userId, name: 'b' }),
			];
			const stranger = passkeyRecord();
			for (const record of [...own, stranger]) {
				await passkeys.insertPasskey(record);
			}

			const listed = [...(await passkeys.listUserPasskeys(userId))].sort(
				(a, b) => a.name.localeCompare(b.name),
			);
			equal(
				listed,
				own,
				'listUserPasskeys should answer the user’s own passkeys, verbatim, and no one else’s',
			);
			equal(
				await passkeys.listUserPasskeys(mintId()),
				[],
				'listUserPasskeys for a user with none answers [], not null',
			);
		},
	},
];
