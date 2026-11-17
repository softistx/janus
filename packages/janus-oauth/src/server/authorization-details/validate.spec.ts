import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import type { OAuthError } from '../errors';
import {
	paying,
	payment,
	refuse,
	resourceUrl,
} from './authorization-details.fixtures';
import { validateAuthorizationDetails } from './validate';

type Input = Parameters<typeof validateAuthorizationDetails>[0];

const run = (details: Input['details'], overrides: Partial<Input> = {}) =>
	validateAuthorizationDetails({
		details,
		resourceUrl,
		resource: paying,
		allowedTypes: ['payment'],
		refuse,
		...overrides,
	});

async function refusal(
	details: Input['details'],
	overrides: Partial<Input> = {},
): Promise<OAuthError> {
	try {
		await run(details, overrides);
	} catch (error) {
		return error as OAuthError;
	}
	throw new Error('expected a refusal');
}

describe('validating authorization details', () => {
	it('accepts a detail that matches its type, and answers the schema output', async () => {
		expect(await run([payment])).toEqual([payment]);
		const loose = {
			...paying,
			authorizationDetails: {
				payment: {
					schema: z.object({ type: z.literal('payment'), amount: z.number() }),
				},
			},
		};
		// A non-strict schema strips what it does not know: the output replaces the input.
		expect(await run([{ ...payment, extra: 1 }], { resource: loose })).toEqual([
			{ type: 'payment', amount: 12.5 },
		]);
	});

	it('checks locations on the schema output, the value that is stored', async () => {
		const answering = (value: unknown): Partial<Input> => ({
			resource: {
				...paying,
				authorizationDetails: {
					payment: {
						schema: {
							'~standard': {
								version: 1,
								vendor: 'test',
								validate: () => ({ value }),
							},
						} as never,
					},
				},
			},
		});
		const error = await refusal(
			[payment],
			answering({ type: 'payment', locations: ['https://other.example.test'] }),
		);
		expect(error.message).toContain('.locations must be exactly');
		const date = run(
			[payment],
			answering({ type: 'payment', when: new Date(0) }),
		);
		await expect(date).rejects.toThrow(TypeError);
		await expect(date).rejects.toThrow(/Date/);
	});

	it('refuses a type the resource does not declare', async () => {
		const error = await refusal([{ type: 'transfer' }], {
			allowedTypes: ['transfer'],
		});
		expect(error.code).toBe('invalid_authorization_details');
		expect(error.message).toContain('not offered for this resource');
	});

	it('refuses an inherited name as a type: toString is no declared type', async () => {
		const error = await refusal([{ type: 'toString' }], {
			allowedTypes: ['toString'],
		});
		expect(error.message).toContain('not offered for this resource');
	});

	it('refuses a type the client may not use, and every type when it lists none', async () => {
		expect((await refusal([payment], { allowedTypes: [] })).message).toContain(
			'not one this client may use',
		);
		expect((await refusal([payment], { allowedTypes: undefined })).code).toBe(
			'invalid_authorization_details',
		);
	});

	it('requires locations, when present, to be exactly the request resource', async () => {
		expect(await run([{ ...payment, locations: [resourceUrl] }])).toHaveLength(
			1,
		);
		for (const locations of [
			[],
			['https://other.example.test'],
			[resourceUrl, 'https://other.example.test'],
			resourceUrl as never,
		]) {
			expect((await refusal([{ ...payment, locations }])).message).toContain(
				'.locations must be exactly',
			);
		}
	});

	it('reports a schema issue as a refusal that names its count, never a value', async () => {
		const error = await refusal([
			{ ...payment, amount: -1, currency: 'SECRET-CURRENCY' },
		]);
		expect(error.code).toBe('invalid_authorization_details');
		expect(error.message).toContain('2 issues');
		expect(error.message).not.toContain('SECRET');
	});

	it('rethrows a schema that throws: a failure is never a refusal', async () => {
		const boom = new Error('database down');
		const throwing = {
			...paying,
			authorizationDetails: {
				payment: {
					schema: {
						'~standard': {
							version: 1 as const,
							vendor: 'test',
							validate: () => {
								throw boom;
							},
						},
					},
				},
			},
		};
		await expect(run([payment], { resource: throwing })).rejects.toBe(boom);
	});

	it('rethrows a schema whose promise rejects', async () => {
		const boom = new Error('async boom');
		const rejecting = {
			...paying,
			authorizationDetails: {
				payment: {
					schema: {
						'~standard': {
							version: 1 as const,
							vendor: 'test',
							validate: () => Promise.reject(boom),
						},
					},
				},
			},
		};
		await expect(run([payment], { resource: rejecting })).rejects.toBe(boom);
	});

	it('throws a TypeError for a schema that answers Infinity', async () => {
		const infinite = {
			...paying,
			authorizationDetails: {
				payment: {
					schema: {
						'~standard': {
							version: 1 as const,
							vendor: 'test',
							validate: () => ({ value: { type: 'payment', n: Infinity } }),
						},
					},
				},
			},
		};
		await expect(run([payment], { resource: infinite })).rejects.toThrow(
			TypeError,
		);
	});

	it('awaits an async schema', async () => {
		const later = {
			...paying,
			authorizationDetails: {
				payment: {
					schema: z
						.object({ type: z.literal('payment') })
						.refine(async () => true),
				},
			},
		};
		expect(await run([{ type: 'payment' }], { resource: later })).toEqual([
			{ type: 'payment' },
		]);
	});

	it('throws a TypeError for a schema that answers something other than an object of its type', async () => {
		const wrong = (value: unknown) => ({
			...paying,
			authorizationDetails: {
				payment: {
					schema: {
						'~standard': {
							version: 1 as const,
							vendor: 'test',
							validate: () => ({ value }),
						},
					},
				},
			},
		});
		for (const value of [null, 'x', [], { type: 'other' }]) {
			await expect(run([payment], { resource: wrong(value) })).rejects.toThrow(
				TypeError,
			);
		}
	});

	it('removes repeats left after normalisation', async () => {
		const strip = {
			...paying,
			authorizationDetails: {
				payment: { schema: z.object({ type: z.literal('payment') }) },
			},
		};
		expect(
			await run(
				[
					{ type: 'payment', a: 1 },
					{ type: 'payment', a: 2 },
				],
				{
					resource: strip,
				},
			),
		).toEqual([{ type: 'payment' }]);
	});
});
