import { describe, expect, test } from 'bun:test';
import { domainOfEmail, normalizeDomain } from '../index';

describe('the domain helpers of the public entry point', () => {
	test('domainOfEmail reads the domain the way forEmail does', () => {
		expect(domainOfEmail('Ada@ACME.example.')).toBe('acme.example');
		expect(domainOfEmail('ada@bücher.example')).toBe('xn--bcher-kva.example');
		expect(domainOfEmail('not an address')).toBeNull();
		expect(domainOfEmail('a@b@c.example')).toBeNull();
	});

	test('normalizeDomain lowercases, punycodes and drops one trailing dot', () => {
		expect(normalizeDomain(' ACME.example. ')).toBe('acme.example');
		expect(normalizeDomain('acme.example..')).toBeNull();
		expect(normalizeDomain('localhost')).toBeNull();
		expect(normalizeDomain(42)).toBeNull();
	});
});
