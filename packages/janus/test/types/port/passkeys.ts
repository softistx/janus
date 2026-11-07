/**
 * The optional `passkeys` slot and its answers. Cases 31–39.
 */

import { createMemoryStores } from '../../../src/auth/port/memory';
import type {
	JanusStores,
	PasskeyRecord,
	PasskeyStore,
} from '../../../src/auth/port/types';
import { sessions, tokens, users } from './fixtures';

declare const passkeys: PasskeyStore;
declare const passkey: PasskeyRecord;

// ── 31. A passkey store missing a method ───────────────────────────────────
// The compiler names the missing method (`deleteUserPasskeys`); the runtime
// net is `assertStores`.
// @ts-expect-error deleteUserPasskeys is missing
const partialPasskeys: PasskeyStore = {
	insertPasskey: passkeys.insertPasskey,
	findPasskey: passkeys.findPasskey,
	listUserPasskeys: passkeys.listUserPasskeys,
	recordPasskeyUse: passkeys.recordPasskeyUse,
	renamePasskey: passkeys.renamePasskey,
	deletePasskey: passkeys.deletePasskey,
};

// ── 32. insertPasskey answering nothing ────────────────────────────────────
// The loser of a race needs the holder's record to learn it lost.
const silentInsert: PasskeyStore = {
	...passkeys,
	// @ts-expect-error insertPasskey answers the record the store holds for the credential
	insertPasskey: async () => {},
};

// ── 33. listUserPasskeys answering null ────────────────────────────────────
const nullList: PasskeyStore = {
	...passkeys,
	// @ts-expect-error listUserPasskeys answers a list, empty when there are none
	listUserPasskeys: async () => null,
};

// ── 34. recordPasskeyUse answering a boolean ───────────────────────────────
// The core needs the updated record, or `null` when the counter moved.
const booleanUse: PasskeyStore = {
	...passkeys,
	// @ts-expect-error recordPasskeyUse answers the updated record or null, not a boolean
	recordPasskeyUse: async () => true,
};

// ── 35. renamePasskey answering a record ───────────────────────────────────
const recordRename: PasskeyStore = {
	...passkeys,
	// @ts-expect-error renamePasskey answers whether it renamed: true or false
	renamePasskey: async () => passkey,
};

// ── 36. deletePasskey answering a record ───────────────────────────────────
const recordDelete: PasskeyStore = {
	...passkeys,
	// @ts-expect-error deletePasskey answers whether it deleted: true or false
	deletePasskey: async () => passkey,
};

// ── 37. A passkey record missing a field ───────────────────────────────────
const { backedUp: _backedUp, ...withoutBackedUp } = passkey;
// @ts-expect-error backedUp is missing
const incomplete: PasskeyRecord = withoutBackedUp;

// ── 38. A passkey never used is null, not undefined ────────────────────────
// @ts-expect-error lastUsedAt is Date | null: a stored absence is null
const undefinedUse: PasskeyRecord = { ...passkey, lastUsedAt: undefined };

// ── 39. A passkey store in the wrong slot ──────────────────────────────────
const swapped: JanusStores = {
	users,
	sessions,
	tokens,
	// @ts-expect-error a token store is not a passkey store
	passkeys: tokens,
};

// ── And the shapes that MUST keep compiling ─────────────────────────────────

// The slot is optional.
const withoutPasskeys: JanusStores = { users, sessions, tokens };

// The reference store provides it.
const reference: JanusStores = createMemoryStores();

// A passkey that has been used.
const used: PasskeyRecord = { ...passkey, lastUsedAt: new Date() };

export const checked = {
	refused: [
		partialPasskeys,
		silentInsert,
		nullList,
		booleanUse,
		recordRename,
		recordDelete,
		incomplete,
		undefinedUse,
		swapped,
	],
	allowed: [withoutPasskeys, reference, used],
};
