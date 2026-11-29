import { createClient } from '../registration/create-client';
import { registerClient } from '../registration/dynamic';
import { supportedDetailTypes } from './authorization-details/options';
import { authenticateClient, clientInfo } from './client-auth';
import { resolveClient } from './clients';
import { deleteClientOf } from './delete-client';
import { authorizeDevice } from './device/authorize';
import { approveDevice, denyDevice, deviceRequest } from './device/decide';
import { exchangeDeviceCode } from './device/exchange';
import { emitOAuthEvent } from './events';
import { exchange, exchangeCode } from './exchange';
import type { ServerContext } from './options';
import { pushAuthorizationRequest } from './par/push';
import { exchangeRefreshToken } from './refresh';
import { revoke } from './revoke';
import type { OAuthServer } from './server-type';

/** The token, device, pushed-request, revocation and client authentication members of an `OAuthServer`. */
export function endpointMembers(
	ctx: ServerContext,
): Pick<
	OAuthServer,
	| 'exchangeCode'
	| 'exchangeRefreshToken'
	| 'authorizeDevice'
	| 'pushAuthorizationRequest'
	| 'deviceRequest'
	| 'approveDevice'
	| 'denyDevice'
	| 'exchangeDeviceCode'
	| 'exchange'
	| 'revoke'
	| 'authenticateClient'
	| 'client'
> {
	return {
		exchangeCode: (params, credentials, dpop) =>
			exchangeCode(ctx, params, credentials, dpop),
		exchangeRefreshToken: (params, credentials, dpop) =>
			exchangeRefreshToken(ctx, params, credentials, dpop),
		authorizeDevice: (params, credentials) =>
			authorizeDevice(ctx, params, credentials),
		pushAuthorizationRequest: (params, credentials, dpop) =>
			pushAuthorizationRequest(ctx, params, credentials ?? null, dpop),
		deviceRequest: (userCode) => deviceRequest(ctx, userCode),
		approveDevice: (who, userCode, approveOptions = {}) =>
			approveDevice(ctx, who, userCode, approveOptions),
		denyDevice: (userCode) => denyDevice(ctx, userCode),
		exchangeDeviceCode: (params, credentials, dpop) =>
			exchangeDeviceCode(ctx, params, credentials, dpop),
		exchange: (params, credentials, dpop) =>
			exchange(ctx, params, credentials, dpop),
		revoke: (params, credentials) => revoke(ctx, params, credentials),
		async authenticateClient(params, credentials, authOptions) {
			const client = await authenticateClient(
				ctx,
				params,
				credentials,
				authOptions,
			);
			return client === null ? null : clientInfo(client);
		},
		async client(clientId) {
			const client = await resolveClient(ctx, clientId);
			return client === null ? null : clientInfo(client);
		},
	};
}

/** The client registration members of an `OAuthServer`. */
export function registrationMembers(
	ctx: ServerContext,
): Pick<
	OAuthServer,
	'createClient' | 'deleteClient' | 'registration' | 'registerClient'
> {
	return {
		createClient: async (client) => {
			const created = await createClient(
				{
					store: ctx.store,
					now: ctx.clock.now(),
					dpop: ctx.dpop !== null,
					tokenExchange: ctx.tokenExchange !== false,
					clientCredentials: ctx.clientCredentials,
					authorizationDetailsTypes: supportedDetailTypes(
						ctx.resources.values(),
					),
				},
				client,
			);
			await emitOAuthEvent(ctx, {
				type: 'oauth.client.registered',
				clientId: created.client.id,
				data: { via: 'createClient', name: created.client.name },
			});
			return created;
		},
		deleteClient: (clientId) => deleteClientOf(ctx, clientId),
		registration: {
			dynamic:
				ctx.dynamicRegistration === 'off' || ctx.dynamicRegistration === 'open'
					? ctx.dynamicRegistration
					: 'restricted',
			metadataDocuments: ctx.fetchMetadata !== null,
		},
		registerClient: async (body) => {
			const registered = await registerClient(
				{
					policy: ctx.dynamicRegistration,
					store: ctx.store,
					now: ctx.clock.now(),
					deviceGrant: ctx.device?.dynamicClients === true,
					dpop: ctx.dpop !== null,
				},
				body,
			);
			await emitOAuthEvent(ctx, {
				type: 'oauth.client.registered',
				clientId: registered.client_id,
				data: { via: 'dynamic', name: registered.client_name },
			});
			return registered;
		},
	};
}
