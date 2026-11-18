import { describe, expect, test } from 'bun:test';
import { fixedClock, SocialError } from '@softistx/janus';
import { rejection } from '../../test/oidc-server';
import { connectionServers } from './server';
import {
	answer,
	DISCOVERY,
	ISSUER,
	metadata,
	reasonOf,
	serversOver,
} from './server.fixtures';

describe('connectionServers guard', () => {
	test('a resolver that never answers ends at the timeout, and the issuer works again after the cooldown', async () => {
		const clock = fixedClock(1_000_000);
		let hang = true;
		const calls: string[] = [];
		const servers = connectionServers({
			timeout: 30,
			clock,
			fetch: async (input) => {
				calls.push(String(input));
				return answer(metadata())();
			},
			resolveHost: () =>
				hang
					? new Promise<string[]>(() => undefined)
					: Promise.resolve(['8.8.8.8']),
		});
		expect(await reasonOf(servers({ issuer: ISSUER }))).toBe('unreachable');
		expect(calls).toEqual([]);
		hang = false;
		await rejection(servers({ issuer: ISSUER })); // cooldown: still the failure
		clock.advance(30_000);
		expect((await servers({ issuer: ISSUER })).as.issuer).toBe(ISSUER);
	});

	for (const issuer of [
		'http://idp.acme.test',
		'https://idp.acme.test?x=SECRET',
		'nope',
		'https://IDP.acme.test',
	]) {
		test(`a malformed issuer is refused and never cached: ${issuer.slice(0, 20)}`, async () => {
			const { servers, calls } = serversOver({
				[DISCOVERY]: answer(metadata()),
			});
			const error = await rejection(servers({ issuer }));
			expect(error).toBeInstanceOf(SocialError);
			expect((error as SocialError).reason).toBe('refused');
			expect(calls).toEqual([]);
		});
	}
});
