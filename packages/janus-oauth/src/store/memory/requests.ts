import type { OAuthStore } from '../types';
import { copy, copyOrNull } from './guards';
import type { MemoryState } from './state';

export function requestStore({
	requests,
}: MemoryState): Pick<
	OAuthStore,
	| 'insertAuthorizationRequest'
	| 'findAuthorizationRequest'
	| 'consumeAuthorizationRequest'
> {
	return {
		async insertAuthorizationRequest(request) {
			if (!requests.has(request.id)) requests.set(request.id, copy(request));
		},
		async findAuthorizationRequest(id) {
			return copyOrNull(requests.get(id));
		},
		async consumeAuthorizationRequest(id, now) {
			const found = requests.get(id);
			if (found === undefined) return null;
			requests.delete(id);
			return found.expiresAt.getTime() > now.getTime() ? copy(found) : null;
		},
	};
}
