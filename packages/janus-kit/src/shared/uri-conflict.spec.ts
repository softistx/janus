import { describe, expect, test } from 'bun:test';
import { isUriConflict } from './uri-conflict';

describe('isUriConflict', () => {
	test('matches an Error whose code is URI_CONFLICT', () => {
		const error = Object.assign(new Error('already connected'), {
			code: 'URI_CONFLICT',
		});
		expect(isUriConflict(error)).toBe(true);
	});

	test('refuses a plain Error, a TypeError and an Error with another code', () => {
		expect(isUriConflict(new Error('down'))).toBe(false);
		expect(isUriConflict(new TypeError('already connected'))).toBe(false);
		expect(
			isUriConflict(Object.assign(new Error('x'), { code: 'TIMEOUT' })),
		).toBe(false);
	});

	test('refuses a non-Error object carrying the code', () => {
		expect(isUriConflict({ code: 'URI_CONFLICT' })).toBe(false);
		expect(isUriConflict(undefined)).toBe(false);
	});
});
