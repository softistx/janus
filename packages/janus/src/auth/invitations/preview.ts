/** `invitations.preview`: what a code names, without spending it. */

import { InvitationInvalidError } from '../../errors/janus-error';
import type { Clock } from '../../time/clock';
import type { Context } from '../context';
import type { InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import type { InvitationPreview } from '../types';
import { isCode } from './input';
import { configuredType, type InvitedType } from './invited-type';
import { toPreview } from './to-invitation';

export async function previewInvitation(
	invitations: InvitationStore,
	clock: Clock,
	settings: NonNullable<Context['config']['invitations']>,
	invited: InvitedType,
	code: unknown,
): Promise<InvitationPreview> {
	const invalid = () =>
		new InvitationInvalidError(
			'invitations.preview: this code names no pending invitation',
			{ field: 'code' },
		);
	if (!isCode(code)) throw invalid();

	const record = await invitations.findInvitationByCodeHash(hashSecret(code));
	// A type no longer configured is as unknown as a spent code.
	const name = record === null ? null : configuredType(settings, record);
	if (
		record === null ||
		name === null ||
		record.status !== 'pending' ||
		record.expiresAt.getTime() <= clock.now().getTime()
	) {
		throw invalid();
	}
	const { api, type } = invited(name);
	if (type.password === null) return toPreview(record, name, false);
	const user = await api.findByEmail(record.email);
	const signsIn = user?.emailVerified === true && user.hasPassword;
	return toPreview(record, name, !signsIn);
}
