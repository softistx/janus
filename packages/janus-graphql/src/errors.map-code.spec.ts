import { describe, expect, it } from 'bun:test';
import { NotFoundError, StoreFailure } from '@softistx/janus';
import { GraphQLError } from 'graphql';
import { denial, janusErrorOf, janusMaskError } from './index';

describe('janusMaskError({ mapCode })', () => {
	const mask = janusMaskError({
		mapCode: (code) =>
			code === 'UNAUTHENTICATED'
				? { code: 'auth.unauthenticated', message: 'Sign in', status: 401 }
				: code === 'SERVICE_UNAVAILABLE'
					? { code: 'auth.unavailable' }
					: undefined,
	});

	it('maps a denial, keeping nodes, path and originalError', () => {
		const original = new GraphQLError('cause');
		const thrown = new GraphQLError('no', {
			path: ['me'],
			originalError: original,
			extensions: { code: 'UNAUTHENTICATED', http: { status: 400 }, more: 1 },
		});
		const masked = mask(thrown, 'x') as GraphQLError;
		expect(masked.message).toBe('Sign in');
		expect(masked.path).toEqual(['me']);
		expect(masked.originalError).toBe(original);
		expect(masked.extensions).toEqual({
			code: 'auth.unauthenticated',
			http: { status: 401 },
			more: 1,
		});
	});

	it('maps a JanusError answer, keeping message and status when not given', () => {
		const thrown = new GraphQLError('down', {
			path: ['r'],
			originalError: new StoreFailure('down'),
		});
		const masked = mask(thrown, 'x') as GraphQLError;
		expect(masked.extensions['code']).toBe('auth.unavailable');
		expect(masked.extensions['http']).toEqual({ status: 503 });
		expect(masked.message).toBe('The service is unavailable, retry later');
		expect(masked.path).toEqual(['r']);
	});

	it('keeps an error mapCode answers undefined for, and an unexpected one', () => {
		const kept = new GraphQLError('gone', {
			extensions: { code: 'INVALID_SCALAR' },
		});
		expect(mask(kept, 'x')).toBe(kept);
		const unexpected = mask(
			new Error('boom'),
			'Unexpected error.',
		) as GraphQLError;
		expect(unexpected.extensions['code']).toBe('INTERNAL_SERVER_ERROR');
	});

	it('leaves an answer alone without mapCode', () => {
		const plain = janusMaskError({});
		const e = denial('FORBIDDEN');
		expect(plain(e, 'x')).toBe(e);
	});
});

describe('janusMaskError({ mapCode }) combinations', () => {
	it('adds http.status to an error that has none', () => {
		const mask = janusMaskError({
			mapCode: () => ({ code: 'mine', status: 418 }),
		});
		const masked = mask(denial('FORBIDDEN'), 'x') as GraphQLError;
		expect(masked.extensions).toEqual({ code: 'mine', http: { status: 418 } });
	});

	it('reports the error before the remap, and maps a custom fallback answer', () => {
		const seen: string[] = [];
		const mask = janusMaskError({
			report: (e) => seen.push(e.code),
			fallback: () => denial('FORBIDDEN'),
			mapCode: (code) => ({ code: `mapped.${code}` }),
		});
		const out = mask(
			new GraphQLError('down', { originalError: new StoreFailure('down') }),
			'x',
		) as GraphQLError;
		expect(seen).toEqual(['STORE_FAILED']);
		expect(out.extensions['code']).toBe('mapped.SERVICE_UNAVAILABLE');
		const viaFallback = mask(new Error('boom'), 'x') as GraphQLError;
		expect(viaFallback.extensions['code']).toBe('mapped.FORBIDDEN');
	});
});

describe('janusErrorOf()', () => {
	it('finds the JanusError under a chain of GraphQLErrors, or itself', () => {
		const janus = new NotFoundError('gone');
		const chain = new GraphQLError('a', {
			originalError: new GraphQLError('b', { originalError: janus }),
		});
		expect(janusErrorOf(chain)).toBe(janus);
		expect(janusErrorOf(janus)).toBe(janus);
	});

	it('answers undefined for anything else', () => {
		expect(janusErrorOf(new Error('x'))).toBeUndefined();
		expect(janusErrorOf(new GraphQLError('x'))).toBeUndefined();
		expect(janusErrorOf('x')).toBeUndefined();
		expect(janusErrorOf(undefined)).toBeUndefined();
	});
});
