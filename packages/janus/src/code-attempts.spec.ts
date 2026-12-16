import { describe, expect, it } from 'bun:test';
import { CODE_ATTEMPTS } from './index';

describe('CODE_ATTEMPTS', () => {
	it('is exported from the package entry, at five attempts', () => {
		expect(CODE_ATTEMPTS).toBe(5);
	});
});
