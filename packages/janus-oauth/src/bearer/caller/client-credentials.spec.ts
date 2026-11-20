import { describe, expect, it } from 'bun:test';
import { oauthCaller } from './user';

describe('oauthCaller and a client-only principal', () => {
	it('carries subjectType client, and leaves a user principal unmarked', () => {
		const base = {
			grantId: 'g',
			clientId: 'c',
			clientName: null,
			scopes: ['read'],
			authorizationDetails: [],
			bound: null,
			jkt: null,
		};
		const client = oauthCaller({
			...base,
			userId: 'c',
			subjectType: 'client',
		} as never);
		expect(client.subjectType).toBe('client');
		expect(oauthCaller({ ...base, userId: 'u' } as never)).not.toHaveProperty(
			'subjectType',
		);
	});
});
