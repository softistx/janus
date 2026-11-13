import type { ConformanceCase } from '../../types';
import { sessionDeletionCases } from './deletion';
import { sessionExtensionCases } from './extension';
import { sessionInsertCases } from './inserts';
import { sessionListCases } from './list';
import { sessionReadCases } from './reads';
import { sessionReauthenticationCases } from './reauthentication';
import { sessionRevocationCases } from './revocation';

/** Every case of the session store, in the order they are described. */
export const sessionStoreCases: readonly ConformanceCase[] = [
	...sessionReadCases,
	...sessionInsertCases,
	...sessionExtensionCases,
	...sessionListCases,
	...sessionReauthenticationCases,
	...sessionRevocationCases,
	...sessionDeletionCases,
];
