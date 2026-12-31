import type { OAuthStore } from '../types';
import { chainStore } from './chain';
import { clientStore } from './clients';
import { codeStore } from './codes';
import { createMemoryContext } from './context';
import { deviceStore } from './device';
import { expiredStore } from './expired';
import { grantStore } from './grants';
import { requestStore } from './requests';
import { rotateStore } from './rotate';
import { sessionRevocationStore } from './session-revocation';
import { tokenStore } from './tokens';
import { undoStore } from './undo';

/**
 * The reference store, in memory: what a test uses, and what an adapter
 * author compares against.
 *
 * **Shipped and documented, not a test helper.** It favours being obviously
 * right over being fast, and keeps the rules for real:
 *
 * - each method does all its work before its first `await`, so it is atomic
 *   on one event loop: two spends of one code, or two rotations of one
 *   refresh token, never both win;
 * - every record is copied in and out;
 * - a code or a token is accepted only as a sha256 hex hash, and a plain one
 *   is refused with a `TypeError`.
 *
 * It holds nothing beyond the process.
 */
export function createMemoryOAuthStore(): OAuthStore {
	const state = createMemoryContext();
	return {
		...clientStore(state),
		...requestStore(state),
		...codeStore(state),
		...deviceStore(state),
		...grantStore(state),
		...tokenStore(state),
		...rotateStore(state),
		...chainStore(state),
		...undoStore(state),
		...sessionRevocationStore(state),
		...expiredStore(state),
	};
}
