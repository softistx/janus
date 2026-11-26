/**
 * The optional capabilities of the API key port, `bound`, `userBound` and
 * `expiryNotice`, and `update`. Cases 46–49, 51 and 52 of the fifty-two — see `fixtures.ts`.
 */

import { createMemoryApiKeys } from '../../../src/auth/port/memory';
import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyStore,
	ApiKeyUpdateMethods,
	ApiKeyUserBoundMethods,
} from '../../../src/auth/port/types';

const keys = createMemoryApiKeys();
const {
	listBoundApiKeys: _list,
	revokeBoundApiKeys: _revoke,
	listUserBoundApiKeys: _userBound,
	listExpiringApiKeys: _expiring,
	markApiKeyExpiryNotified: _mark,
	updateApiKey: _update,
	...base
} = keys;

// ── 46. Half of the `bound` pair ───────────────────────────────────────────
// An adapter that claims the capability names its interface, so the compiler
// names the missing method; `assertApiKeyStore` is the runtime net.
// @ts-expect-error revokeBoundApiKeys is missing
const halfBound: ApiKeyStore & ApiKeyBoundMethods = {
	...base,
	listBoundApiKeys: keys.listBoundApiKeys,
};

// ── 47. markApiKeyExpiryNotified answering nothing ─────────────────────────
// A sweep claims a key before it sends; `void` would let two sweeps send.
const silentMark: ApiKeyStore & ApiKeyExpiryNoticeMethods = {
	...base,
	listExpiringApiKeys: keys.listExpiringApiKeys,
	// @ts-expect-error markApiKeyExpiryNotified answers whether this call wrote
	markApiKeyExpiryNotified: async () => {},
};

// ── 48. revokeBoundApiKeys without the user ────────────────────────────────
// It revokes one member's keys for the object, never every holder's.
// @ts-expect-error revokeBoundApiKeys takes the user id first
void keys.revokeBoundApiKeys({ type: 'workspace', id: 'w1' }, new Date());

// ── 49. listUserBoundApiKeys without the user ──────────────────────────────
// It lists one user's keys of the object, never every holder's: `userId` first.
// @ts-expect-error listUserBoundApiKeys takes the user id first
void keys.listUserBoundApiKeys(null, { first: 10, after: null });

// ── 51. An update patch that rewrites the secret ───────────────────────────
// The hash is what a key is; a patch carries only what an owner may edit.
// @ts-expect-error secretHash is not patchable
void keys.updateApiKey('k', { secretHash: 'b'.repeat(64) });

// ── 52. updateApiKey answering nothing ─────────────────────────────────────
// A rotation claims the old key by its answer; `void` would let two win.
const silentUpdate: ApiKeyStore & ApiKeyUpdateMethods = {
	...base,
	// @ts-expect-error updateApiKey answers the record as written, or null
	updateApiKey: async () => {},
};

// ── And the shapes that MUST keep compiling ─────────────────────────────────

// A store without either capability is still a store.
const minimal: ApiKeyStore = base;

// A class implements the port, and a capability beside it.
class BoundStore implements ApiKeyStore, ApiKeyBoundMethods {
	insertApiKey = keys.insertApiKey;
	findApiKey = keys.findApiKey;
	listUserApiKeys = keys.listUserApiKeys;
	touchApiKey = keys.touchApiKey;
	revokeApiKey = keys.revokeApiKey;
	revokeUserApiKeys = keys.revokeUserApiKeys;
	deleteUserApiKeys = keys.deleteUserApiKeys;
	listBoundApiKeys = keys.listBoundApiKeys;
	revokeBoundApiKeys = keys.revokeBoundApiKeys;
}

// `userBound` rides on `bound`; `null` asks for the unbound keys.
class UserBoundStore extends BoundStore implements ApiKeyUserBoundMethods {
	listUserBoundApiKeys = keys.listUserBoundApiKeys;
}
void keys.listUserBoundApiKeys('u', null, { first: 10, after: null });

// An update patch: details null removes them, replacedBy marks a rotation.
void keys.updateApiKey('k', {
	name: 'renamed',
	scopes: ['mail:send'],
	details: null,
	expiresAt: new Date(),
	replacedBy: 'k2',
});

export {
	BoundStore,
	halfBound,
	minimal,
	silentMark,
	silentUpdate,
	UserBoundStore,
};
