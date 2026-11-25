import { describe, expect, it } from 'bun:test';
import { isPhoneAddress, normalizePhone } from './phone';

describe('normalizePhone', () => {
	it('answers E.164: separators stripped, a leading 00 read as +', () => {
		expect(normalizePhone('+237600000001')).toBe('+237600000001');
		expect(normalizePhone(' +237 6 00-00.00 01 ')).toBe('+237600000001');
		expect(normalizePhone('(+33) 6 12 34 56 78')).toBe('+33612345678');
		expect(normalizePhone('0033612345678')).toBe('+33612345678');
	});

	it('answers null for anything else: no +, a leading zero, too short, too long, letters', () => {
		for (const value of [
			'',
			'612345678',
			'0612345678',
			'+0612345678',
			'+1234567',
			'+1234567890123456',
			'+33 6 12 34 56 7a',
			'+33+612345678',
			'tel:+33612345678',
		]) {
			expect(normalizePhone(value)).toBeNull();
		}
	});

	it('keeps 8 to 15 digits', () => {
		expect(normalizePhone('+12345678')).toBe('+12345678');
		expect(normalizePhone('+123456789012345')).toBe('+123456789012345');
	});
});

describe('isPhoneAddress', () => {
	it('tells a token sent to a phone from one sent to an e-mail', () => {
		expect(isPhoneAddress('+237600000001')).toBe(true);
		expect(isPhoneAddress('ada@example.test')).toBe(false);
		expect(isPhoneAddress('')).toBe(false);
	});
});
