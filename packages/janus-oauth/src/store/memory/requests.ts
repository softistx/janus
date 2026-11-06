import type { OAuthStore } from '../types';
import type { MemoryContext } from './context';
import { copy, copyOrNull } from './records';

export function requestStore({
	requests,
}: MemoryContext): Pick<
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
