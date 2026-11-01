import { describe, expect, it } from 'bun:test';
import { mintId } from '../../ids/id';
import { mintSecret } from '../secrets';
import { apiKeyHint, apiKeyToken, parseApiKeyToken } from './token';

describe('an API key token', () => {
	it('round-trips id and secret under its prefix', () => {
		const id = mintId();
		const secret = mintSecret();
		const token = apiKeyToken('sl_', id, secret);

		expect(token).toMatch(/^sl_[0-9a-f]{32}_[A-Za-z0-9_-]{43}$/);
		expect(parseApiKeyToken('sl_', token)).toEqual({ id, secret });
	});

	it('holds the secret even when it contains the separator', () => {
		const id = mintId();
		const secret = `${'_'.repeat(5)}${mintSecret().slice(5)}`;
		expect(parseApiKeyToken('sl_', apiKeyToken('sl_', id, secret))).toEqual({
			id,
			secret,
		});
	});

	it.each([
		['another prefix', (t: string) => t.replace('sl_', 'xx_')],
		['no prefix', (t: string) => t.slice(3)],
		['a short secret', (t: string) => t.slice(0, -1)],
		['a long secret', (t: string) => `${t}a`],
		['a non-hex id', (t: string) => `sl_${'z'.repeat(32)}${t.slice(35)}`],
		[
			'an id of the wrong version',
			(t: string) => `sl_${'0'.repeat(32)}${t.slice(35)}`,
		],
		['a bad secret character', (t: string) => `${t.slice(0, -1)}+`],
		['a missing separator', (t: string) => `${t.slice(0, 35)}-${t.slice(36)}`],
		['a session token', () => mintSecret()],
		['nothing', () => ''],
	])('is not a key when it has %s', (_name, damage) => {
		const token = apiKeyToken('sl_', mintId(), mintSecret());
		expect(parseApiKeyToken('sl_', damage(token))).toBeNull();
	});

	it('hints at the start of the token without the secret', () => {
		const id = '0192ab12-0000-7000-8000-000000000001';
		expect(apiKeyHint('sl_', id)).toBe('sl_0192ab…');
	});
});
