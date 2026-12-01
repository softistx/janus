import { describe, expect, it } from 'bun:test';
import * as barrel from '../index';
import { backchannelUriProblem } from './backchannel';

describe('backchannelUriProblem', () => {
	it('is exported from the package barrel', () => {
		expect(barrel.backchannelUriProblem).toBe(backchannelUriProblem);
	});

	it('accepts a valid https URL', () => {
		expect(backchannelUriProblem('https://client.example/logout')).toBeNull();
		expect(
			backchannelUriProblem('https://client.example:8443/b?x=1'),
		).toBeNull();
	});

	it.each([
		['http://client.example/logout', 'must be an https: URL'],
		['http://localhost/logout', 'must be an https: URL'],
		['/logout', 'is not an absolute URL'],
		['https://client.example/logout#frag', 'must not carry a fragment'],
		['https://user:pw@client.example/logout', 'must not carry credentials'],
		[`https://client.example/${'a'.repeat(2048)}`, 'is too long'],
		[42, 'must be a string'],
	])('refuses %p', (uri, problem) => {
		expect(backchannelUriProblem(uri)).toBe(problem);
	});
});
