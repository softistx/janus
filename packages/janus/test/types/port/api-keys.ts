/**
 * The optional capabilities of the API key port, `bound` and `expiryNotice`.
 * Cases 46–48 of the forty-eight — see `fixtures.ts`.
 */

import { createMemoryApiKeys } from '../../../src/auth/port/memory';
import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyStore,
} from '../../../src/auth/port/types';

const keys = createMemoryApiKeys();
const {
	listBoundApiKeys: _list,
	revokeBoundApiKeys: _revoke,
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

export { BoundStore, halfBound, minimal, silentMark };
