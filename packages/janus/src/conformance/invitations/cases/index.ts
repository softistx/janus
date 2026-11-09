import type { InvitationCase } from '../types';
import { invitationInsertCases } from './insert';
import { invitationListCases } from './list';
import { invitationUpdateCases } from './update';

/** Every case of the invitation store, outages aside, in the order they are described. */
export const invitationStoreCases: readonly InvitationCase[] = [
	...invitationInsertCases,
	...invitationListCases,
	...invitationUpdateCases,
];
