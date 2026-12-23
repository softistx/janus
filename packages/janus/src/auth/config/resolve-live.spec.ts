import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

/** What a JavaScript caller can pass: the types refuse all of it. */
const wire = (config: object) =>
	janus({
		user: z.strictObject({ email: z.email() }),
		store: createMemoryStores(),
		hasher,
		...(config as Record<never, never>),
	});

describe('signInCode.live and magicLink.live', () => {
	it.each(['latest', 'all', undefined])('takes %s', (live) => {
		expect(() =>
			wire({ signInCode: { live }, magicLink: { live } }),
		).not.toThrow();
	});

	it.each([
		[{ signInCode: 'all' }, 'signInCode must be an object — { live }'],
		[{ signInCode: null }, 'signInCode must be an object — { live }'],
		[
			{ signInCode: { live: 'newest' } },
			"signInCode.live must be 'latest' or 'all'",
		],
		[
			{ signInCode: { live: true } },
			"signInCode.live must be 'latest' or 'all'",
		],
		[
			{ magicLink: { live: 'ALL' } },
			"magicLink.live must be 'latest' or 'all'",
		],
	])('refuses %j with a TypeError', (config, message) => {
		expect(() => wire(config)).toThrow(TypeError);
		expect(() => wire(config)).toThrow(message);
	});
});
