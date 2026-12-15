import { describe, expect, test } from 'bun:test';
import type { ResolvedConfig } from '../config';
import { isLegacy, relyingPartyFor, rpIdOf } from './relying-party';
import type { PasskeyRelyingParty } from './verifier';

const party = (rpId: string, origin: string): PasskeyRelyingParty => ({
	rpId,
	rpName: 'Clinic',
	origins: [origin],
	userVerification: 'preferred',
});
const settings = {
	rp: party('example', 'https://example'),
	legacy: new Map([['a.example', party('a.example', 'https://a.example')]]),
} as unknown as NonNullable<ResolvedConfig['passkeys']>;

describe('relying party of a passkey', () => {
	test('a record without rpId is the instance’s', () => {
		expect(rpIdOf(settings, {})).toBe('example');
		expect(isLegacy(settings, {})).toBe(false);
		expect(isLegacy(settings, { rpId: 'example' })).toBe(false);
	});

	test('finds the instance’s and each legacy entry’s relying party, by exact match only', () => {
		expect(relyingPartyFor(settings, 'example')?.origins).toEqual([
			'https://example',
		]);
		expect(relyingPartyFor(settings, 'a.example')?.origins).toEqual([
			'https://a.example',
		]);
		for (const other of [
			'b.example',
			'x.a.example',
			'a.example.evil.test',
			'evil-a.example',
			'A.EXAMPLE',
			'',
			'__proto__',
			'constructor',
		]) {
			expect(relyingPartyFor(settings, other)).toBeNull();
		}
		expect(isLegacy(settings, { rpId: 'a.example' })).toBe(true);
	});
});
