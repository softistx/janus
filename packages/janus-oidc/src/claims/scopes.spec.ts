import { describe, expect, test } from 'bun:test';
import * as entry from '../index';
import {
	mergedScopeClaims,
	STANDARD_SCOPE_CLAIMS,
	scopeClaimsOf,
} from './scopes';

describe('scopeClaims adds to the standard scopes', () => {
	test('a table naming `profile` keeps the standard profile claims', () => {
		const merged = mergedScopeClaims({ profile: ['department'] });
		expect(merged['profile']).toEqual([
			...(STANDARD_SCOPE_CLAIMS['profile'] ?? []),
			'department',
		]);
	});

	test('a claim already in the standard list is not repeated', () => {
		const merged = mergedScopeClaims({
			email: ['email', 'backup_email', 'backup_email'],
		});
		expect(merged['email']).toEqual([
			'email',
			'email_verified',
			'backup_email',
		]);
	});

	test('own scopes and untouched standard scopes stay as they are', () => {
		const merged = mergedScopeClaims({ roles: ['roles'] });
		expect(merged['roles']).toEqual(['roles']);
		expect(merged['phone']).toEqual(STANDARD_SCOPE_CLAIMS['phone']);
	});

	test('a function table is unioned the same way', async () => {
		const table = await scopeClaimsOf(async () => ({ address: ['country'] }))(
			'https://a.example',
		);
		expect(table['address']).toEqual(['address', 'country']);
	});

	test('the package entry exports STANDARD_SCOPE_CLAIMS', () => {
		expect(entry.STANDARD_SCOPE_CLAIMS).toBe(STANDARD_SCOPE_CLAIMS);
	});

	test('a merge leaves STANDARD_SCOPE_CLAIMS unchanged', () => {
		const before = JSON.stringify(STANDARD_SCOPE_CLAIMS);
		mergedScopeClaims({ profile: ['x'] });
		expect(JSON.stringify(STANDARD_SCOPE_CLAIMS)).toBe(before);
		expect(STANDARD_SCOPE_CLAIMS['email']).toEqual(['email', 'email_verified']);
	});

	test('STANDARD_SCOPE_CLAIMS and its lists are frozen', () => {
		expect(Object.isFrozen(STANDARD_SCOPE_CLAIMS)).toBe(true);
		expect(Object.isFrozen(STANDARD_SCOPE_CLAIMS['email'])).toBe(true);
	});
});
