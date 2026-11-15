import { describe, expect, it } from 'bun:test';
import { issuer, resource, setup } from '../../../test/flow';
import type { DPoPAlgorithm } from '../../dpop/types';
import { resolveOptions } from '../options';

describe('DPoP options', () => {
	const base = () => {
		const { auth, store } = setup();
		return {
			auth,
			store,
			issuer,
			resources: { [resource]: { scopes: ['read'] } },
		};
	};

	it('is off when the option is absent', () => {
		expect(resolveOptions(base()).dpop).toBeNull();
	});

	it('defaults to ES256 and EdDSA, a 60 s proof, optional, no nonce', () => {
		expect(resolveOptions({ ...base(), dpop: {} }).dpop).toEqual({
			algorithms: ['ES256', 'EdDSA'],
			proofLifetimeMs: 60_000,
			required: false,
			nonceSecret: null,
		});
	});

	it('takes the options as written', () => {
		const ctx = resolveOptions({
			...base(),
			dpop: {
				algorithms: ['PS256'],
				proofLifetime: '30s',
				required: true,
				nonce: { secret: 's3cret' },
			},
		});
		expect(ctx.dpop).toEqual({
			algorithms: ['PS256'],
			proofLifetimeMs: 30_000,
			required: true,
			nonceSecret: 's3cret',
		});
	});

	it('refuses an empty algorithm list', () => {
		expect(() =>
			resolveOptions({ ...base(), dpop: { algorithms: [] } }),
		).toThrow(/must not be empty/);
	});

	it('refuses an unknown algorithm', () => {
		expect(() =>
			resolveOptions({
				...base(),
				dpop: { algorithms: ['HS256' as DPoPAlgorithm] },
			}),
		).toThrow(/unknown algorithm "HS256"/);
	});

	it('refuses an empty nonce secret', () => {
		expect(() =>
			resolveOptions({ ...base(), dpop: { nonce: { secret: '' } } }),
		).toThrow(TypeError);
	});

	it('refuses a bad proof lifetime', () => {
		expect(() =>
			resolveOptions({ ...base(), dpop: { proofLifetime: 'soon' as '1s' } }),
		).toThrow(TypeError);
	});
});
