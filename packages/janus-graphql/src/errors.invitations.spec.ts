import { describe, expect, it } from 'bun:test';
import { InvitationInvalidError, InvitationLimitError } from '@softistx/janus';
import { janusGraphQLError } from './errors';

describe('janusGraphQLError() on invitation refusals', () => {
	it('carries maxActive on INVITATION_LIMIT', () => {
		const error = janusGraphQLError(
			new InvitationLimitError('full', { maxActive: 50 }),
		);

		expect(error.extensions['code']).toBe('INVITATION_LIMIT');
		expect(error.extensions['maxActive']).toBe(50);
	});

	it('carries field on INVITATION_INVALID', () => {
		const error = janusGraphQLError(
			new InvitationInvalidError('bad', { field: 'email' }),
		);

		expect(error.extensions['code']).toBe('INVITATION_INVALID');
		expect(error.extensions['field']).toBe('email');
	});
});
