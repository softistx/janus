import type { MemoryContext } from './context';

/**
 * Spends the approved, unconsumed device authorizations that `matches`:
 * `status: 'denied'`, `consumedAt` left null, so a later poll answers
 * `denied` and revokes nothing. `spare` is the `userCodeHash` of the approval
 * being given right now, which is left alone.
 */
export function spendDevices(
	{ devices }: MemoryContext,
	matches: (device: {
		readonly grantId?: string | undefined;
		readonly userId?: string | undefined;
		readonly clientId: string;
		readonly resource: string;
	}) => boolean,
	spare?: string,
): void {
	for (const [hash, device] of devices) {
		if (
			device.status === 'approved' &&
			device.consumedAt === null &&
			device.userCodeHash !== spare &&
			matches(device)
		) {
			devices.set(hash, { ...device, status: 'denied' });
		}
	}
}
