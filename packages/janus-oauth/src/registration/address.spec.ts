import { describe, expect, it } from 'bun:test';
import { isPublicAddress } from './address';

describe('isPublicAddress', () => {
	it.each([
		'8.8.8.8',
		'1.1.1.1',
		'93.184.216.34',
		'172.15.0.1',
		'172.32.0.1',
		'100.63.255.255',
		'100.128.0.1',
		'2606:4700:4700::1111',
		'2001:4860:4860::8888',
		'::ffff:8.8.8.8',
		'64:ff9b::808:808',
		'2002:808:808::1',
	])('%s is public', (address) => {
		expect(isPublicAddress(address)).toBe(true);
	});

	it.each([
		'0.0.0.0',
		'10.0.0.1',
		'100.64.0.1',
		'127.0.0.1',
		'127.255.255.254',
		'169.254.169.254',
		'172.16.0.1',
		'172.31.255.255',
		'192.0.0.8',
		'192.168.1.1',
		'198.18.0.1',
		'198.51.100.7',
		'203.0.113.9',
		'224.0.0.1',
		'240.0.0.1',
		'255.255.255.255',
		'::',
		'::1',
		'[::1]',
		'fe80::1',
		'fe80::1%en0',
		'fc00::1',
		'fd12:3456::1',
		'fec0::1',
		'ff02::1',
		'::127.0.0.1',
		'::ffff:127.0.0.1',
		'::ffff:7f00:1',
		'::ffff:10.0.0.1',
		'::ffff:169.254.169.254',
		'64:ff9b::a00:1',
		'64:ff9b:1::1',
		'2002:7f00:1::1',
		'2001:db8::1',
		'2001::1',
		'100::1',
	])('%s is not', (address) => {
		expect(isPublicAddress(address)).toBe(false);
	});

	it.each([
		'',
		'example.com',
		'1.2.3',
		'1.2.3.4.5',
		'999.1.1.1',
		'1::2::3',
		'0x7f.1',
		'not an ip',
	])('%p does not parse, so it is not public', (address) => {
		expect(isPublicAddress(address)).toBe(false);
	});
});
