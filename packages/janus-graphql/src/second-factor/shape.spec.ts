import { describe, expect, it } from 'bun:test';
import { secondFactorChallengeOut } from './shape';

const result = {
	challenge: 'c'.repeat(32),
	expiresAt: new Date(Date.UTC(2026, 10, 4)),
	methods: ['totp'],
};

describe('secondFactorChallengeOut', () => {
	it('answers without a request, and throws nothing', () => {
		expect(secondFactorChallengeOut(result)).toEqual({
			challenge: result.challenge,
			expiresAt: '2026-11-04T00:00:00.000Z',
			methods: ['totp'],
			passkeyOptions: null,
		});
	});
});
