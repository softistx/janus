/** The name a user gives a passkey: what `register` and `rename` accept. */

import { PasskeyError } from '../../errors/janus-error';
import { isStorable } from '../../stores/storable';

const NAME_MAX = 100;

/** The trimmed name, or `PASSKEY_INVALID` with `field: 'name'`. Nothing is read or spent first. */
export function checkName(name: unknown, where: string): string {
	const trimmed = typeof name === 'string' ? name.trim() : '';
	if (trimmed.length < 1 || trimmed.length > NAME_MAX || !isStorable(trimmed)) {
		throw new PasskeyError(
			'PASSKEY_INVALID',
			`${where}: name must be 1 to ${NAME_MAX} characters once trimmed`,
			{ field: 'name' },
		);
	}
	return trimmed;
}
