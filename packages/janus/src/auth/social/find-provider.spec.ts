import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { fakeProvider } from '../../../test/social';
import { StoreFailure } from '../../errors/janus-error';
import type { ResolvedSocial, SocialProviderResolver } from '../config';
import { findProvider } from './find-provider';

const google = fakeProvider('google').provider;
const acme = fakeProvider('acme').provider;

function socialOf(resolveProvider: SocialProviderResolver | null) {
	const asked: string[] = [];
	const social: ResolvedSocial = {
		providers: new Map([['google', google]]),
		resolveProvider:
			resolveProvider === null
				? null
				: async (name) => {
						asked.push(name);
						return resolveProvider(name);
					},
		signUp: false,
		freshWithinMs: 600_000,
	};
	return { social, asked };
}

describe('findProvider', () => {
	it('answers null for a type without social', async () => {
		expect(await findProvider(null, 'google')).toBeNull();
	});

	it('lets a static provider win without asking the resolver', async () => {
		const { social, asked } = socialOf(async () => acme);

		expect(await findProvider(social, 'google')).toBe(google);
		expect(asked).toEqual([]);
	});

	it('asks the resolver for a name the map lacks', async () => {
		const { social, asked } = socialOf(async () => acme);

		expect(await findProvider(social, 'acme')).toBe(acme);
		expect(asked).toEqual(['acme']);
	});

	it('answers null when there is no resolver', async () => {
		expect(await findProvider(socialOf(null).social, 'acme')).toBeNull();
	});

	it.each(['Acme', '1acme', '', 'acme_corp', 'a'.repeat(33), '../acme'])(
		'never lets the name %p reach the resolver',
		async (name) => {
			const { social, asked } = socialOf(async () => acme);

			expect(await findProvider(social, name)).toBeNull();
			expect(asked).toEqual([]);
		},
	);

	it('answers null for the resolver’s null', async () => {
		const { social } = socialOf(async () => null);

		expect(await findProvider(social, 'acme')).toBeNull();
	});

	it.each([
		['undefined', undefined],
		['an object with no calls', {}],
		['a string', 'acme'],
	])('refuses %s as a provider, with a TypeError', async (_, answer) => {
		const { social } = socialOf(async () => answer as never);

		expect(await rejection(findProvider(social, 'acme'))).toBeInstanceOf(
			TypeError,
		);
	});

	it('lets what the resolver throws through, identity kept', async () => {
		const failure = new StoreFailure('connections down', {
			cause: null,
		});
		const { social } = socialOf(async () => {
			throw failure;
		});

		expect(await rejection(findProvider(social, 'acme'))).toBe(failure);
	});
});
