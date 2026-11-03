import { describe, expect, it } from 'bun:test';
import { freshnessMs } from './cache-control';

const now = new Date('2026-11-03T12:00:00Z');
const rules = { defaultMs: 3_600_000, maxMs: 86_400_000 };
const fresh = (headers: Record<string, string>) =>
	freshnessMs(new Headers(headers), now, rules);

describe('freshnessMs', () => {
	it('uses the default when the response says nothing', () => {
		expect(fresh({})).toBe(3_600_000);
	});
	it('follows max-age', () => {
		expect(fresh({ 'cache-control': 'public, max-age=120' })).toBe(120_000);
		expect(fresh({ 'cache-control': 'MAX-AGE="30"' })).toBe(30_000);
	});
	it('is 0 for no-store, no-cache and max-age=0', () => {
		expect(fresh({ 'cache-control': 'no-store' })).toBe(0);
		expect(fresh({ 'cache-control': 'max-age=600, no-cache' })).toBe(0);
		expect(fresh({ 'cache-control': 'max-age=0' })).toBe(0);
	});
	it('falls back to Expires, measured from Date', () => {
		expect(
			fresh({
				date: 'Tue, 03 Nov 2026 12:00:00 GMT',
				expires: 'Tue, 03 Nov 2026 12:10:00 GMT',
			}),
		).toBe(600_000);
		expect(fresh({ expires: 'Tue, 03 Nov 2026 11:00:00 GMT' })).toBe(0);
		expect(fresh({ expires: 'garbage' })).toBe(3_600_000);
	});
	it('prefers max-age to Expires', () => {
		expect(
			fresh({
				'cache-control': 'max-age=10',
				expires: 'Wed, 04 Nov 2026 12:00:00 GMT',
			}),
		).toBe(10_000);
	});
	it('takes Age off, and never passes the cap', () => {
		expect(fresh({ 'cache-control': 'max-age=100', age: '40' })).toBe(60_000);
		expect(fresh({ 'cache-control': 'max-age=100', age: '400' })).toBe(0);
		expect(fresh({ 'cache-control': 'max-age=99999999' })).toBe(86_400_000);
	});
});
