import { describe, expect, test } from 'bun:test';
import {
	mergedScopeClaims,
	releasableClaims,
	releasedClaims,
} from './claims/scopes';

const table = mergedScopeClaims({ roles: ['roles'], read: ['roles'] });

describe('which claims a scope releases', () => {
	test('profile, email, address and phone follow Core §5.4', () => {
		const all = {
			name: 'A',
			email: 'a@b.test',
			address: {},
			phone_number: '1',
			nickname: 'ada',
		};
		expect(releasedClaims(all, ['openid'], table)).toEqual({});
		expect(releasedClaims(all, ['openid', 'email'], table)).toEqual({
			email: 'a@b.test',
		});
		expect(releasedClaims(all, ['profile'], table)).toEqual({
			name: 'A',
			nickname: 'ada',
		});
		expect(releasedClaims(all, ['address', 'phone'], table)).toEqual({
			address: {},
			phone_number: '1',
		});
	});

	test('an unknown scope releases nothing; an undefined claim is dropped', () => {
		expect(
			releasedClaims(
				{ email: undefined, name: 'A' },
				['email', 'mystery'],
				table,
			),
		).toEqual({});
	});

	test('a reserved claim is never released, even by a scope that names it', () => {
		const own = mergedScopeClaims({
			odd: ['iss', 'sub', 'acr', 'sid', 'roles'],
		});
		expect(
			releasedClaims(
				{ iss: 'x', sub: 'x', acr: 'x', sid: 'x', roles: ['r'] },
				['odd'],
				own,
			),
		).toEqual({ roles: ['r'] });
		expect(releasableClaims(own)).not.toContain('iss');
	});

	test('your scope adds to a standard one of the same name', () => {
		const own = mergedScopeClaims({ email: ['backup_email'] });
		expect(
			releasedClaims(
				{ email: 'a', email_verified: true, backup_email: 'b' },
				['email'],
				own,
			),
		).toEqual({ email: 'a', email_verified: true, backup_email: 'b' });
	});
});
