import { describe, expect, it } from 'bun:test';
import { apiOf, type SurfaceSpec } from './api';

interface Api {
	readonly feature: { readonly on: true };
}

const spec: SurfaceSpec<Api> = {
	name: 'someResolvers',
	key: 'feature',
	complete: (holder) => holder?.feature !== undefined,
	missing: 'auth has none',
	missingOf: (type) => `auth.${type} has none`,
};

describe('apiOf', () => {
	const feature = { on: true } as const;

	it('answers auth itself with one user type or none named', () => {
		const auth = { feature };
		expect(apiOf<Api>(auth, undefined, spec)).toBe(auth);
		expect(apiOf<Api>(auth, 'staff', spec)).toBe(auth);
	});

	it('answers auth[type] with several user types', () => {
		const staff = { feature };
		expect(apiOf<Api>({ staff }, 'staff', spec)).toBe(staff);
	});

	it('names the caller when auth has no surface', () => {
		expect(() => apiOf<Api>({}, undefined, spec)).toThrow(
			new TypeError('someResolvers(): auth has none'),
		);
	});

	it('names the caller and the type when auth[type] has none', () => {
		expect(() => apiOf<Api>({ staff: {} }, 'staff', spec)).toThrow(
			new TypeError('someResolvers(): auth.staff has none'),
		);
		expect(() => apiOf<Api>({}, 'ghost', spec)).toThrow(
			new TypeError('someResolvers(): auth.ghost has none'),
		);
	});
});
