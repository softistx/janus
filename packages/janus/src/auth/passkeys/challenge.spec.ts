import { describe, expect, it } from 'bun:test';
import { resolveSealer } from '../sealing';
import { assertionChallenge } from './challenge';

const key = (fill: number) => Buffer.alloc(32, fill).toString('base64');
const sealer = resolveSealer([{ id: 'k1', key: key(1) }], 'spec');

describe('assertionChallenge', () => {
	it('is deterministic: the same secret derives the same challenge', () => {
		expect(assertionChallenge(sealer, 'secondFactor', 'secret')).toBe(
			assertionChallenge(sealer, 'secondFactor', 'secret'),
		);
	});

	it('is base64url, 32 bytes, and not the secret', () => {
		const challenge = assertionChallenge(sealer, 'secondFactor', 'secret');
		expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(challenge).not.toContain('secret');
	});

	it('is domain-separated: a sign-in’s and a step-up’s differ for one secret', () => {
		expect(assertionChallenge(sealer, 'secondFactor', 'secret')).not.toBe(
			assertionChallenge(sealer, 'stepUp', 'secret'),
		);
	});

	it('depends on the secret and on the key', () => {
		const other = resolveSealer([{ id: 'k1', key: key(2) }], 'spec');
		const base = assertionChallenge(sealer, 'stepUp', 'secret');
		expect(assertionChallenge(sealer, 'stepUp', 'another')).not.toBe(base);
		expect(assertionChallenge(other, 'stepUp', 'secret')).not.toBe(base);
	});
});
