/** `invitations.preview`: what a code names, without spending it. */

import type { Clock } from '../../time/clock';
import type { Context } from '../context';
import type { InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import type { InvitationPreview } from '../types';
import { invalidCode, refusalOf } from './claim';
import { isCode } from './input';
import { configuredType, type InvitedType } from './invited-type';
import { toPreview } from './to-invitation';

const WHERE = 'invitations.preview';

export async function previewInvitation(
	invitations: InvitationStore,
	clock: Clock,
	settings: NonNullable<Context['config']['invitations']>,
	invited: InvitedType,
	code: unknown,
): Promise<InvitationPreview> {
	const Where = 'invitations.preview';
	if (!isCode(code)) throw invalidCode(Where);

	const record = await invitations.findInvitationByCodeHash(hashSecret(code));
	// A type no longer configured is as unknown as a spent code.
	const name = record === null ? null : configuredType(settings, record);
	const refusal = refusalOf(clock, record);
	if (record === null || name === null || refusal !== null) {
		throw invalidCode(
			Where,
			name === null ? 'unknown' : (refusal ?? 'unknown'),
		);
	}
	const { api, type } = invited(name);
	if (type.password === null) return toPreview(record, name, false);
	const user = await api.findByEmail(record.email);
	const signsIn = user?.emailVerified === true && user.hasPassword;
	return toPreview(record, name, !signsIn);
}
