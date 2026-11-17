/**
 * What the device authorization grant (RFC 8628) refuses. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import { oauthResolvers } from '../../../src/graphql/index';
import {
	createOAuthServer,
	type OAuthAuthorizationDetail,
	type OAuthClientGrantType,
	type OAuthDeviceDecision,
	type OAuthDevicePollExpectation,
	type OAuthDeviceRequestView,
	type OAuthStore,
} from '../../../src/index';
import { auth, issuer, oauth, resources, store } from '../setup';

declare const user: { readonly id: string };

// What compiles: the grant on, with dynamic registration allowed, and a client listing the URN.
const server = createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	deviceAuthorization: {
		verificationUri: 'https://id.example.test/device',
		dynamicClients: true,
	},
	lifetimes: { deviceCode: '10m', devicePollInterval: '5s' },
});
const deviceGrant: OAuthClientGrantType =
	'urn:ietf:params:oauth:grant-type:device_code';
void store.upsertClient({
	id: 'tv' as never,
	name: 'TV',
	redirectUris: [],
	source: 'registered',
	createdAt: new Date(),
	expiresAt: null,
	grantTypes: [deviceGrant],
});

// The URN is the grant type, not the short name the RFC's title suggests.
// @ts-expect-error 'device_code' is not an OAuthClientGrantType
const shortName: OAuthClientGrantType = 'device_code';
void shortName;

// A client's grant types are a list, not the URN alone.
void store.upsertClient({
	id: 'tv' as never,
	name: 'TV',
	redirectUris: [],
	source: 'registered',
	createdAt: new Date(),
	expiresAt: null,
	// @ts-expect-error grantTypes is a list of OAuthClientGrantType
	grantTypes: 'urn:ietf:params:oauth:grant-type:device_code',
});

// The device options are an object with a verification URI, not an empty one.
// @ts-expect-error verificationUri is required
createOAuthServer({ auth, store, issuer, resources, deviceAuthorization: {} });

// The verification page is a string, not a URL object.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	deviceAuthorization: {
		// @ts-expect-error verificationUri is a string
		verificationUri: new URL('https://id.example.test/device'),
	},
});

// A duration written in words.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	lifetimes: {
		// @ts-expect-error '10 minutes' is not a Duration
		deviceCode: '10 minutes',
	},
});

// Dynamic registration is a flag, not a policy word.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	deviceAuthorization: {
		verificationUri: 'https://id.example.test/device',
		// @ts-expect-error dynamicClients is a boolean
		dynamicClients: 'open',
	},
});

// The rate-limit hook is a function, not a label.
oauthResolvers({
	oauth,
	// @ts-expect-error beforeUserCodeLookup is a function of the context
	beforeUserCodeLookup: 'count',
});

// What compiles: an approval bound to a workspace, a decision with its grant, a poll with who polls.
void server.approveDevice(user, 'X', { bound: { type: 'w', id: '1' } });
const approved: OAuthDeviceDecision = {
	status: 'approved',
	userId: 'u1' as never,
	grantId: 'g1' as never,
	scopes: ['read'],
};
void approved;

// A grant bound to a workspace by its id alone.
// @ts-expect-error bound is an OAuthBound ({ type, id }), not an id
void server.approveDevice(user, 'WDJB-MJHT', { bound: 'w1' });

// A user code is a string.
// @ts-expect-error the user code is typed in, so it is a string
void server.approveDevice(user, 12345678);

// A decision to approve that names no grant.
// @ts-expect-error an approved decision needs its grantId
const noGrant: OAuthDeviceDecision = {
	status: 'approved',
	userId: 'u1' as never,
	scopes: ['read'],
};
void noGrant;

// A decision that is neither approved nor denied.
// @ts-expect-error 'pending' is not a decision
const pending: OAuthDeviceDecision = { status: 'pending' };
void pending;

declare const storeWithDevice: Required<
	Pick<OAuthStore, 'pollDeviceAuthorization'>
>;
declare const hash: Parameters<
	typeof storeWithDevice.pollDeviceAuthorization
>[0];
void storeWithDevice.pollDeviceAuthorization(hash, new Date(), {
	clientId: 'tv',
	resource: null,
});

// A poll that does not say who is polling.
// @ts-expect-error pollDeviceAuthorization needs the expectation
void storeWithDevice.pollDeviceAuthorization(hash, new Date());

// An expectation without the resource (`null` says "none named").
// @ts-expect-error resource is required, null when the request named none
const noResource: OAuthDevicePollExpectation = { clientId: 'tv' };
void noResource;

// The view the verification page renders carries every requested detail: a hand-built one cannot leave them out.
// @ts-expect-error a hand-built OAuthDeviceRequestView needs authorizationDetails
const noDetails: OAuthDeviceRequestView = {
	client: { id: 'tv', name: 'TV' },
	resource: 'https://api.example.test',
	scopes: ['read'],
	expiresAt: new Date(),
};
void noDetails;

declare const view: OAuthDeviceRequestView;
const shown: readonly OAuthAuthorizationDetail[] = view.authorizationDetails;
void shown;

// @ts-expect-error authorizationDetails is readonly
view.authorizationDetails = [];
