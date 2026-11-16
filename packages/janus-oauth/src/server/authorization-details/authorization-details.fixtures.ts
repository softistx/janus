/** Shared by the authorization details' specs: a refusal builder and a payment type. */

import { z } from 'zod';
import { fail } from '../errors';
import type { OAuthResource } from '../option-types';

export const refuse = fail('invalid_authorization_details');

export const resourceUrl = 'https://api.example.test/mcp';

/** A resource that declares `payment` (a strict object) and offers one scope. */
export const paying: OAuthResource = {
	scopes: ['read'],
	authorizationDetails: {
		payment: {
			schema: z.strictObject({
				type: z.literal('payment'),
				locations: z.array(z.string()).optional(),
				amount: z.number().positive(),
				currency: z.string().length(3),
			}),
		},
	},
};

export const payment = {
	type: 'payment',
	amount: 12.5,
	currency: 'EUR',
} as const;
