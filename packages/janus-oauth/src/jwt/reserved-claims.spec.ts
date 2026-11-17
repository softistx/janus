import { describe, expect, it } from 'bun:test';
import { RESERVED_ACCESS_TOKEN_CLAIMS } from './sign';

describe('RESERVED_ACCESS_TOKEN_CLAIMS', () => {
	it('holds the token exchange claims, which only the server writes', () => {
		const reserved: readonly string[] = RESERVED_ACCESS_TOKEN_CLAIMS;
		expect(reserved).toContain('act');
		expect(reserved).toContain('may_act');
	});

	it("holds authorization_details (RFC 9396 §9.1): the details of the token are the server's", () => {
		const reserved: readonly string[] = RESERVED_ACCESS_TOKEN_CLAIMS;
		expect(reserved).toContain('authorization_details');
	});
});
