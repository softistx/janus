import { describe, expect, it } from 'bun:test';
import { issuer, resource, setup } from '../../test/flow';
import { resolveOptions } from './options';

describe('pushed authorization request options', () => {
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
		expect(resolveOptions(base()).par).toBeNull();
	});

	it('defaults to optional pushing with a 60 s lifetime', () => {
		const ctx = resolveOptions({ ...base(), pushedAuthorizationRequests: {} });
		expect(ctx.par).toEqual({ required: false, pushedRequestMs: 60_000 });
	});

	it('takes required and the lifetime as written', () => {
		const ctx = resolveOptions({
			...base(),
			pushedAuthorizationRequests: { required: true },
			lifetimes: { pushedRequest: '30s' },
		});
		expect(ctx.par).toEqual({ required: true, pushedRequestMs: 30_000 });
	});

	it('refuses a pushed request that outlives the pending request', () => {
		expect(() =>
			resolveOptions({
				...base(),
				pushedAuthorizationRequests: {},
				lifetimes: { request: '30s', pushedRequest: '2m' },
			}),
		).toThrow(
			/lifetimes.pushedRequest must not be longer than lifetimes.request/,
		);
	});

	it('refuses a default lifetime longer than a short pending request', () => {
		expect(() =>
			resolveOptions({
				...base(),
				pushedAuthorizationRequests: {},
				lifetimes: { request: '30s' },
			}),
		).toThrow(TypeError);
	});
});
