import { describe, expect, it } from 'bun:test';
import { hashOAuthSecret } from '../../secrets';
import {
	displayUserCode,
	generateUserCode,
	hashUserCode,
	normaliseUserCode,
} from './user-code';

describe('device user code', () => {
	it('draws eight letters of the twenty consonants', () => {
		for (let i = 0; i < 200; i += 1) {
			expect(generateUserCode()).toMatch(/^[BCDFGHJKLMNPQRSTVWXZ]{8}$/);
		}
	});

	it('shows the code as XXXX-XXXX', () => {
		expect(displayUserCode('BCDFGHJK')).toBe('BCDF-GHJK');
	});

	it('normalises what was typed: uppercase, no dash, no space', () => {
		expect(normaliseUserCode('bcdf-ghjk')).toBe('BCDFGHJK');
		expect(normaliseUserCode(' bc df - gh jk ')).toBe('BCDFGHJK');
		expect(hashUserCode('bcdf ghjk')).toBe(hashOAuthSecret('BCDFGHJK'));
	});
});
