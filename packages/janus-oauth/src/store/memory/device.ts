import { OAUTH_DEVICE_SLOW_DOWN_MS } from '../device-slow-down';
import type {
	OAuthDeviceAuthorizationRecord,
	OAuthDeviceAuthorizations,
} from '../types';
import type { MemoryContext } from './context';
import { copy, copyOrNull, hashed } from './records';

/** Each method does all its work before its first `await`, so it is atomic on one event loop. */
export function deviceStore({
	devices,
}: MemoryContext): Required<OAuthDeviceAuthorizations> {
	const byUserCode = (userCodeHash: string) =>
		[...devices.values()].find((one) => one.userCodeHash === userCodeHash);

	return {
		async insertDeviceAuthorization(authorization) {
			hashed(authorization.deviceCodeHash, 'deviceCodeHash');
			hashed(authorization.userCodeHash, 'userCodeHash');
			if (
				devices.has(authorization.deviceCodeHash) ||
				byUserCode(authorization.userCodeHash) !== undefined
			) {
				return false;
			}
			devices.set(authorization.deviceCodeHash, copy(authorization));
			return true;
		},
		async findDeviceAuthorization(userCodeHash) {
			return copyOrNull(byUserCode(userCodeHash));
		},
		async decideDeviceAuthorization(userCodeHash, decision, now) {
			const found = byUserCode(userCodeHash);
			if (
				found === undefined ||
				found.status !== 'pending' ||
				found.expiresAt.getTime() <= now.getTime()
			) {
				return null;
			}
			// An approval sets the details it carries and removes the request's
			// when it carries none; a denial leaves them.
			const { authorizationDetails: _asked, ...rest } = found;
			const next: OAuthDeviceAuthorizationRecord = copy({
				...(decision.status === 'approved' ? rest : found),
				...decision,
			});
			devices.set(found.deviceCodeHash, next);
			return copy(next);
		},
		async pollDeviceAuthorization(deviceCodeHash, now, expect) {
			const found = devices.get(deviceCodeHash);
			if (
				found === undefined ||
				found.clientId !== expect.clientId ||
				(expect.resource !== null && found.resource !== expect.resource)
			) {
				return { status: 'absent' };
			}
			if (found.consumedAt !== null) {
				return { status: 'replayed', authorization: copy(found) };
			}
			if (found.expiresAt.getTime() <= now.getTime()) {
				return { status: 'expired' };
			}
			if (found.status === 'denied') return { status: 'denied' };
			const tooFast =
				found.lastPolledAt !== null &&
				now.getTime() < found.lastPolledAt.getTime() + found.intervalMs;
			if (tooFast) {
				const intervalMs = found.intervalMs + OAUTH_DEVICE_SLOW_DOWN_MS;
				devices.set(deviceCodeHash, {
					...found,
					intervalMs,
					lastPolledAt: new Date(now.getTime()),
				});
				return { status: 'slow_down', intervalMs };
			}
			const polled = { ...found, lastPolledAt: new Date(now.getTime()) };
			if (found.status === 'pending') {
				devices.set(deviceCodeHash, polled);
				return { status: 'pending' };
			}
			devices.set(deviceCodeHash, {
				...polled,
				consumedAt: new Date(now.getTime()),
			});
			return { status: 'approved', authorization: copy(found) };
		},
	};
}
