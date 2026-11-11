import type { InvitationCase } from '../types';
import { invitationActorCases } from './actors';
import { invitationImportedCases } from './imported';
import { invitationInsertCases } from './insert';
import { invitationListCases } from './list';
import { invitationListLapsedCases } from './list-lapsed';
import { invitationListStatusCases } from './list-status';
import { invitationScopeCases } from './scope';
import { invitationUpdateCases } from './update';

/** Every case of the invitation store, outages aside, in the order they are described. */
export const invitationStoreCases: readonly InvitationCase[] = [
	...invitationInsertCases,
	...invitationImportedCases,
	...invitationListCases,
	...invitationListLapsedCases,
	...invitationListStatusCases,
	...invitationScopeCases,
	...invitationUpdateCases,
	...invitationActorCases,
];
