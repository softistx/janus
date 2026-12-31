import { describe, expect, it } from 'bun:test';
import { isId, mintId } from '@softistx/janus';
import { chainBirth, mintChainId } from './chain-id';

describe('chain ids', () => {
	it('is a UUIDv7 that tells the instant it was given, even after a later id', () => {
		const earlier = new Date(Date.UTC(2020, 0, 1));
		mintId(Date.UTC(2040, 0, 1));
		const chainId = mintChainId(earlier);
		expect(isId(chainId)).toBe(true);
		expect(chainBirth(chainId)).toEqual(earlier);
	});

	it('two of one instant differ', () => {
		const now = new Date(Date.UTC(2026, 0, 1));
		expect(mintChainId(now)).not.toBe(mintChainId(now));
	});

	it('tells no time for what is not a UUIDv7', () => {
		for (const chainId of [
			'custom-1',
			'',
			'3f1c2a9e-1111-4222-8333-444455556666',
			`${mintChainId(new Date(0))}0`,
		]) {
			expect(chainBirth(chainId)).toBeNull();
		}
	});
});
