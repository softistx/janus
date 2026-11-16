import { describe, expect, it } from 'bun:test';
import { issuer, resource, setup } from '../../../test/flow';
import { createMemoryDPoPReplayCache } from '../../dpop/replay';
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

	const replay = createMemoryDPoPReplayCache();

	it('is off when the option is absent', () => {
		expect(resolveOptions(base()).dpop).toBeNull();
	});

	it('defaults to ES256 and EdDSA, a 60 s proof, optional, no nonce', () => {
		expect(resolveOptions({ ...base(), dpop: { replay } }).dpop).toEqual({
			algorithms: ['ES256', 'EdDSA'],
			proofLifetimeMs: 60_000,
			required: false,
			nonces: null,
			replay,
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
				replay,
			},
		});
		expect(ctx.dpop?.algorithms).toEqual(['PS256']);
		expect(ctx.dpop?.proofLifetimeMs).toBe(30_000);
		expect(ctx.dpop?.required).toBe(true);
		expect(ctx.dpop?.replay).toBe(replay);
		const nonce = ctx.dpop?.nonces?.current() ?? '';
		expect(nonce).not.toBe('');
		expect(ctx.dpop?.nonces?.accepts(nonce)).toBe(true);
	});

	it('needs a replay cache unless nonces are on', () => {
		expect(() => resolveOptions({ ...base(), dpop: {} })).toThrow(
			/needs dpop\.replay/,
		);
		const ctx = resolveOptions({
			...base(),
			dpop: { nonce: { secret: 's3cret' } },
		});
		expect(ctx.dpop?.replay).toBeNull();
		expect(ctx.dpop?.nonces).not.toBeNull();
	});

	it('refuses an empty algorithm list', () => {
		expect(() =>
			resolveOptions({ ...base(), dpop: { replay, algorithms: [] } }),
		).toThrow(/must not be empty/);
	});

	it('refuses an unknown algorithm', () => {
		expect(() =>
			resolveOptions({
				...base(),
				dpop: { algorithms: ['HS256' as DPoPAlgorithm], replay },
			}),
		).toThrow(/unknown algorithm "HS256"/);
	});

	it('refuses an empty nonce secret', () => {
		expect(() =>
			resolveOptions({ ...base(), dpop: { replay, nonce: { secret: '' } } }),
		).toThrow(TypeError);
	});

	it('refuses a bad proof lifetime', () => {
		expect(() =>
			resolveOptions({
				...base(),
				dpop: { replay, proofLifetime: 'soon' as '1s' },
			}),
		).toThrow(TypeError);
	});
});
