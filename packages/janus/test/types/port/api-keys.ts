/**
 * The optional capabilities of the API key port, `bound`, `userBound` and
 * `expiryNotice`. Cases 46–49 of the forty-nine — see `fixtures.ts`.
 */

import { createMemoryApiKeys } from '../../../src/auth/port/memory';
import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyStore,
	ApiKeyUserBoundMethods,
} from '../../../src/auth/port/types';

const keys = createMemoryApiKeys();
const {
	listBoundApiKeys: _list,
	revokeBoundApiKeys: _revoke,
	listUserBoundApiKeys: _userBound,
	listExpiringApiKeys: _expiring,
	markApiKeyExpiryNotified: _mark,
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

export { BoundStore, halfBound, minimal, silentMark, UserBoundStore };
