import { describe, expect, test } from 'bun:test';
import { versionsToCheck } from './check-published-types';

const PACKAGES = [
	{ name: '@softistx/janus', version: '1.0.0' },
	{ name: '@softistx/janus-hono', version: '2.0.0' },
];

describe('versionsToCheck', () => {
	test('takes the tree’s versions, but the ones asked for', () => {
		expect(
			versionsToCheck(PACKAGES, [
				'@softistx/janus@1.2.3',
				'@softistx/janus-hono',
			]),
		).toEqual({
			'@softistx/janus': '1.2.3',
			'@softistx/janus-hono': '2.0.0',
		});
	});

	test('refuses a package of another repository', () => {
		expect(() => versionsToCheck(PACKAGES, ['hono@4'])).toThrow('hono');
	});
});
