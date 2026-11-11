import { describe, expect, it } from 'bun:test';
import { basic } from '../../test/flow';
import { basicCredentials } from './basic';

const request = (authorization: string) =>
	new Request('https://id.example.test/token', {
		method: 'POST',
		headers: { authorization },
	});

describe('basicCredentials', () => {
	it('decodes the form-urlencoded id and secret: +, %, space, colon and non-ASCII', () => {
		const id = 'client+one%25 two';
		const secret = 'p+s%w d:é/=';
		expect(basicCredentials(request(basic(id, secret)))).toEqual({
			clientId: id,
			clientSecret: secret,
		});
	});

	it('reads a literal + in the encoded form as a space (RFC 6749 §2.3.1)', () => {
		const header = `Basic ${btoa('a+b:c+d%2Be')}`;
		expect(basicCredentials(request(header))).toEqual({
			clientId: 'a b',
			clientSecret: 'c d+e',
		});
	});

	it('is null without an Authorization header', () => {
		expect(
			basicCredentials(new Request('https://id.example.test/token')),
		).toBeNull();
	});
});
