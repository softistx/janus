/**
 * `setEmailVerified` answers the type's user. It adds no refused shape, so
 * the count of plausible mistakes is unchanged; the shapes that must keep
 * compiling are here.
 */

import type { User } from '../../../src/index';
import { clinic } from './fixtures';

async function allowed(userId: string) {
	const patient: User<'patient'> = await clinic.patient.setEmailVerified(
		userId,
		true,
		{ ifVersion: 1 },
	);
	return patient.emailVerified;
}

export const checked = { allowed };
