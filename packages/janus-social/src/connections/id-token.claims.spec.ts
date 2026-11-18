import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from 'bun:test';
import {
	CLIENT,
	defaults,
	exchange,
	NOW,
	type Rig,
	refusal,
} from './id-token.fixtures';
import { ISSUER } from './server.fixtures';

beforeEach(() => setSystemTime(new Date(NOW * 1000)));
afterEach(() => setSystemTime());

const withClaims = (claims: Record<string, unknown>): Rig => ({
	...defaults(),
	claims,
});
const accepted = async (claims: Record<string, unknown>, policy = {}) =>
	expect(
		(await exchange(withClaims(claims), policy)).claims?.sub,
	).toBeDefined();
/** oauth4webapi compares claims and answers with this code; the ones it lacks are ours (`check`). */
const COMPARISON = 'OAUTH_JWT_CLAIM_COMPARISON_FAILED';
const INVALID = 'OAUTH_INVALID_RESPONSE';
const TIMESTAMP = 'OAUTH_JWT_TIMESTAMP_CHECK_FAILED';
const refused = (claims: Record<string, unknown>, policy = {}) =>
	refusal(exchange(withClaims(claims), policy));

describe('audience and authorized party', () => {
	test('an aud array with several members needs azp, equal to the client id', async () => {
		const aud = [CLIENT, 'https://api.other.test'];
		expect(await refused({ aud })).toBe(COMPARISON);
		expect(await refused({ aud, azp: 'someone-else' })).toBe(COMPARISON);
		await accepted({ aud, azp: CLIENT });
	});

	test('an azp that is not the client id is refused even with one audience', async () => {
		expect(await refused({ azp: 'someone-else' })).toBe('azp');
		expect(await refused({ aud: [CLIENT], azp: 'someone-else' })).toBe('azp');
		expect(await refused({ azp: 42 })).toBe('azp');
		await accepted({ azp: CLIENT });
		await accepted({ aud: [CLIENT] });
	});

	test('an audience without the client id is refused', async () => {
		expect(await refused({ aud: 'someone-else' })).toBe(COMPARISON);
		expect(await refused({ aud: ['a', 'b'], azp: CLIENT })).toBe(COMPARISON);
		expect(await refused({ aud: [] })).toBe(COMPARISON);
		expect(await refused({ aud: undefined })).toBe(INVALID);
	});
});

describe('issuer and subject', () => {
	test('an issuer that is not the connection issuer, byte for byte', async () => {
		for (const iss of [
			'https://evil.test',
			`${ISSUER}/`,
			ISSUER.toUpperCase(),
			`${ISSUER} `,
			undefined,
		]) {
			expect(await refused({ iss })).toBe(
				iss === undefined ? INVALID : COMPARISON,
			);
		}
	});

	test('a subject that is empty, too long or not a string', async () => {
		expect(await refused({ sub: '' })).toBe('sub');
		expect(await refused({ sub: 'x'.repeat(256) })).toBe('sub');
		expect(await refused({ sub: 12 })).toBe(INVALID);
		expect(await refused({ sub: undefined })).toBe(INVALID);
		await accepted({ sub: 'x'.repeat(255) });
	});
});

describe('nonce', () => {
	test('a missing, wrong or non-string nonce is refused', async () => {
		expect(await refused({ nonce: undefined })).toBe(INVALID);
		expect(await refused({ nonce: 'another-flows-nonce' })).toBe(COMPARISON);
		expect(await refused({ nonce: 12 })).toBe(COMPARISON);
	});
});

describe('exp and nbf, with the default tolerance of 30 s', () => {
	test('exp: 29 s past is accepted, 30 s past is refused', async () => {
		await accepted({ exp: NOW - 29 });
		expect(await refused({ exp: NOW - 30 })).toBe(TIMESTAMP);
		expect(await refused({ exp: NOW - 31 })).toBe(TIMESTAMP);
		expect(await refused({ exp: undefined })).toBe(INVALID);
		expect(await refused({ exp: String(NOW + 300) })).toBe(INVALID);
	});

	test('nbf: 30 s ahead is accepted, 31 s ahead is refused', async () => {
		await accepted({ nbf: NOW + 30 });
		expect(await refused({ nbf: NOW + 31 })).toBe(TIMESTAMP);
	});

	test('with a tolerance of 0, exp equal to now is refused and one second more is accepted', async () => {
		expect(await refused({ exp: NOW }, { clockTolerance: 0 })).toBe(TIMESTAMP);
		await accepted({ exp: NOW + 1 }, { clockTolerance: 0 });
	});
});

describe('iat', () => {
	test('30 s in the future is accepted, 31 s is refused', async () => {
		await accepted({ iat: NOW + 30 });
		expect(await refused({ iat: NOW + 31 })).toBe('iat');
	});

	test('the tolerance moves the line: 0 refuses a second ahead, 300 takes five minutes', async () => {
		await accepted({ iat: NOW }, { clockTolerance: 0 });
		expect(await refused({ iat: NOW + 1 }, { clockTolerance: 0 })).toBe('iat');
		await accepted({ iat: NOW + 300 }, { clockTolerance: 300 });
		expect(await refused({ iat: NOW + 301 }, { clockTolerance: 300 })).toBe(
			'iat',
		);
	});

	test('a missing or non-number iat is refused', async () => {
		expect(await refused({ iat: undefined })).toBe(INVALID);
		expect(await refused({ iat: 'now' })).toBe(INVALID);
	});

	test('a far-past iat is not a failure by itself: exp bounds the token', async () => {
		await accepted({ iat: NOW - 86_400, exp: NOW + 60 });
	});
});

describe('the tolerance at wiring', () => {
	test('above 300 s, negative, fractional or not a number is a TypeError, named and without a value', async () => {
		for (const clockTolerance of [
			301,
			-1,
			1.5,
			Number.NaN,
			Number.POSITIVE_INFINITY,
		]) {
			const error = await exchange(defaults(), { clockTolerance }).catch(
				(e: unknown) => e,
			);
			expect(error).toBeInstanceOf(TypeError);
			expect((error as Error).message).toContain('clockTolerance');
			expect((error as Error).message).not.toContain(String(clockTolerance));
		}
	});

	test('0 and 300 are accepted', async () => {
		await accepted({}, { clockTolerance: 0 });
		await accepted({}, { clockTolerance: 300 });
	});
});
