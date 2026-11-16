import { describe, expect, it } from 'bun:test';
import { OAuthError } from '../errors';
import { refuse } from './authorization-details.fixtures';
import {
	MAX_DETAILS,
	MAX_DETAILS_AUTHORIZE_BYTES,
	MAX_DETAILS_BYTES,
	MAX_DETAILS_DEPTH,
	MAX_TYPE_LENGTH,
	parseAuthorizationDetails,
} from './parse';

const parse = (raw: string, max = MAX_DETAILS_BYTES) =>
	parseAuthorizationDetails(raw, max, refuse);

function refusal(raw: string, max = MAX_DETAILS_BYTES): OAuthError {
	try {
		parse(raw, max);
	} catch (error) {
		return error as OAuthError;
	}
	throw new Error('expected a refusal');
}

describe('parsing authorization_details', () => {
	it('reads an array of objects', () => {
		expect(parse('[{"type":"payment","amount":1},{"type":"read"}]')).toEqual([
			{ type: 'payment', amount: 1 },
			{ type: 'read' },
		]);
	});

	it('removes a repeated detail, keeping the request order', () => {
		expect(
			parse(
				'[{"type":"b"},{"type":"a","n":1},{"n":1,"type":"a"},{"type":"b"}]',
			),
		).toEqual([{ type: 'b' }, { type: 'a', n: 1 }]);
	});

	it('refuses with invalid_authorization_details', () => {
		const error = refusal('nope');
		expect(error).toBeInstanceOf(OAuthError);
		expect(error.code).toBe('invalid_authorization_details');
		expect(error.status).toBe(400);
	});

	it('refuses what is not a non-empty array of objects', () => {
		for (const raw of [
			'{}',
			'[]',
			'"x"',
			'[1]',
			'[[]]',
			'[null]',
			'[{"type":"a"},"b"]',
		]) {
			expect(refusal(raw).code).toBe('invalid_authorization_details');
		}
	});

	it('refuses a type that is missing, not a string, empty or too long', () => {
		for (const raw of [
			'[{}]',
			'[{"type":1}]',
			'[{"type":""}]',
			`[{"type":"${'a'.repeat(MAX_TYPE_LENGTH + 1)}"}]`,
		]) {
			expect(refusal(raw).message).toContain('.type must be a string');
		}
		expect(parse(`[{"type":"${'a'.repeat(MAX_TYPE_LENGTH)}"}]`)).toHaveLength(
			1,
		);
	});

	it('caps the number of details', () => {
		const some = (n: number) =>
			JSON.stringify(Array.from({ length: n }, (_, i) => ({ type: `t${i}` })));
		expect(parse(some(MAX_DETAILS))).toHaveLength(MAX_DETAILS);
		expect(refusal(some(MAX_DETAILS + 1)).message).toContain(
			`more than ${MAX_DETAILS}`,
		);
	});

	it('caps the size in bytes, not characters, with a smaller cap at /authorize', () => {
		const raw = `[{"type":"a","note":"${'é'.repeat(MAX_DETAILS_AUTHORIZE_BYTES / 2)}"}]`;
		expect(refusal(raw, MAX_DETAILS_AUTHORIZE_BYTES).message).toContain(
			`longer than ${MAX_DETAILS_AUTHORIZE_BYTES} bytes`,
		);
		expect(parse(raw)).toHaveLength(1);
		expect(
			refusal(`[{"type":"${'a'.repeat(MAX_DETAILS_BYTES)}"}]`).message,
		).toContain(`longer than ${MAX_DETAILS_BYTES} bytes`);
	});

	it('caps the nesting depth', () => {
		const nested = (levels: number) =>
			`[{"type":"a","n":${'['.repeat(levels)}${']'.repeat(levels)}}]`;
		// The array and the detail count for two levels.
		expect(parse(nested(MAX_DETAILS_DEPTH - 2))).toHaveLength(1);
		expect(refusal(nested(MAX_DETAILS_DEPTH - 1)).message).toContain(
			`deeper than ${MAX_DETAILS_DEPTH}`,
		);
	});

	it('refuses a key written twice, at any depth', () => {
		for (const raw of [
			'[{"type":"a","type":"b"}]',
			'[{"type":"a","x":{"y":1,"y":2}}]',
			'[{"type":"a","x":[{"k":1,"k":1}]}]',
			'[{"type":"a","k\\u0065y":1,"key":2}]',
		]) {
			expect(refusal(raw).message).toContain('writes a key twice');
		}
	});

	it('does not mistake a string value or a repeated key in two objects for a duplicate', () => {
		expect(
			parse(
				'[{"type":"a","x":"type","y":"x"},{"type":"a","x":"type","y":"z"}]',
			),
		).toHaveLength(2);
		expect(parse('[{"type":"a","x":"a\\"b:c,d"}]')).toHaveLength(1);
	});

	it('keeps __proto__ as a plain key', () => {
		const [detail] = parse('[{"type":"a","__proto__":{"admin":true}}]');
		expect(Object.getPrototypeOf(detail)).toBe(Object.prototype);
		expect((detail as { admin?: unknown }).admin).toBeUndefined();
		expect(Object.keys(detail ?? {})).toContain('__proto__');
	});

	it('never puts a value in a message', () => {
		const secret = 'IBAN-FR7612345';
		for (const raw of [
			`[{"type":"${secret}","type":"x"}]`,
			`[{"type":1,"iban":"${secret}"}]`,
			`{"iban":"${secret}"`,
		]) {
			expect(refusal(raw).message).not.toContain(secret);
		}
	});

	it('refuses numbers that have no faithful form', () => {
		for (const number of ['1e400', '12345678901234567890', '1e21', '-1e21']) {
			expect(refusal(`[{"type":"a","n":${number}}]`).message).toBe(
				'authorization_details holds a number outside the safe range',
			);
		}
	});

	it('accepts a safe integer and a fraction', () => {
		const [detail] = parse('[{"type":"a","n":9007199254740991,"f":0.1}]');
		expect(detail).toEqual({ type: 'a', n: 9007199254740991, f: 0.1 });
	});

	it('accepts exactly the byte limit and refuses one byte more', () => {
		const base = '[{"type":"a","p":""}]';
		const exact = base.replace('""', `"${'x'.repeat(100 - base.length)}"`);
		expect(exact.length).toBe(100);
		expect(parse(exact, 100)).toHaveLength(1);
		expect(refusal(`${exact} `, 100).message).toContain('longer than 100');
		// Multi-byte text is counted in bytes, not characters.
		const wide = base.replace('""', `"${'é'.repeat(50)}"`);
		expect(wide.length).toBeLessThan(100);
		expect(refusal(wide, 100).message).toContain('longer than 100');
	});
});
