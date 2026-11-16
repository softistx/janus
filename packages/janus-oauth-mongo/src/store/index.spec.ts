import { describe, expect, it } from 'bun:test';
import type { Db } from 'mongodb';
import { createMongoOAuth } from './index';

describe('createMongoOAuth', () => {
	it.each([
		['undefined', undefined],
		['object', null],
	])('names the missing db when given %s', (label, value) => {
		expect(() => createMongoOAuth(value as unknown as Db)).toThrow(
			new TypeError(
				`createMongoOAuth: pass the Db your app opened with @softistx/mongo (got ${label})`,
			),
		);
	});
});
