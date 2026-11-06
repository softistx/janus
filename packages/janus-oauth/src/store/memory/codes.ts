import type { OAuthStore } from '../types';
import type { MemoryContext } from './context';
import { copy, hashed } from './records';

export function codeStore({
	codes,
}: MemoryContext): Pick<OAuthStore, 'insertOAuthCode' | 'consumeOAuthCode'> {
	return {
		async insertOAuthCode(code) {
			hashed(code.codeHash, 'codeHash');
			if (!codes.has(code.codeHash)) codes.set(code.codeHash, copy(code));
		},
		async consumeOAuthCode(codeHash, now) {
			const found = codes.get(codeHash);
			if (found === undefined) return { status: 'absent' };
			if (found.consumedAt !== null) {
				return { status: 'replayed', code: copy(found) };
			}
			if (found.expiresAt.getTime() <= now.getTime()) {
				return { status: 'absent' };
			}
			codes.set(codeHash, { ...found, consumedAt: new Date(now.getTime()) });
			return { status: 'consumed', code: copy(found) };
		},
	};
}
