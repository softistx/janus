import { describe, expect, it } from 'bun:test';
import {
	InvitationInvalidError,
	InvitationLimitError,
	TokenError,
} from '@softistx/janus';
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

	it('carries reason on INVITATION_INVALID for a refused code', () => {
		for (const reason of [
			'unknown',
			'expired',
			'accepted',
			'revoked',
		] as const) {
			const error = janusGraphQLError(
				new InvitationInvalidError('bad', { field: 'code', reason }),
			);

			expect(error.extensions['code']).toBe('INVITATION_INVALID');
			expect(error.extensions['field']).toBe('code');
			expect(error.extensions['reason']).toBe(reason);
		}
	});

	it('leaves reason out when the error carries none', () => {
		const error = janusGraphQLError(
			new InvitationInvalidError('bad', { field: 'email' }),
		);

		expect('reason' in error.extensions).toBe(false);
	});

	it('keeps a foreign reason out of the response', () => {
		const foreign = janusGraphQLError(
			new InvitationInvalidError('bad', {
				field: 'code',
				reason: 'wrongPassword',
			}),
		);
		const other = janusGraphQLError(
			new TokenError('CODE_INVALID', 'bad', { reason: 'throttled' }),
		);

		expect('reason' in foreign.extensions).toBe(false);
		expect('reason' in other.extensions).toBe(false);
	});
});
