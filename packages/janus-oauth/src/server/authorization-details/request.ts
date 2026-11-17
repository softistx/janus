/** The `authorization_details` parameter of an authorization request (RFC 9396 §2): read, then validated for the request's resource and client. */

import type { OAuthClientRecord } from '../../store/types';
import { type Fail, fail as plainFail } from '../errors';
import type { OAuthResource } from '../option-types';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { supportedDetailTypes } from './options';
import {
	MAX_DETAILS_AUTHORIZE_BYTES,
	parseAuthorizationDetails,
} from './parse';
import type { OAuthAuthorizationDetail } from './types';
import { validateAuthorizationDetails } from './validate';

/**
 * The validated details of a request, `[]` when it carries none. A request
 * that carries the parameter on a server where no resource declares a type is
 * `invalid_request`; a malformed, unknown, unpermitted or schema-failing
 * detail is `invalid_authorization_details`. Both are built by `fail`, so
 * `/authorize` redirects them and `/par` answers them as JSON. A message
 * reports a shape, never a value.
 *
 * `maxBytes` is `MAX_DETAILS_AUTHORIZE_BYTES` at `/authorize` (a URL), else
 * `MAX_DETAILS_BYTES`.
 */
export async function requestedAuthorizationDetails(
	ctx: ServerContext,
	input: {
		readonly params: OAuthParams;
		readonly client: OAuthClientRecord;
		readonly resourceUrl: string;
		readonly resource: OAuthResource;
		readonly maxBytes?: number;
	},
	fail: Fail = plainFail,
): Promise<OAuthAuthorizationDetail[]> {
	const refuse = fail('invalid_authorization_details');
	const raw = param(input.params, 'authorization_details', refuse);
	if (raw === undefined) return [];
	if (supportedDetailTypes(ctx.resources.values()).length === 0) {
		throw fail('invalid_request')(
			'authorization_details is not supported by this server',
		);
	}
	const details = parseAuthorizationDetails(
		raw,
		input.maxBytes ?? MAX_DETAILS_AUTHORIZE_BYTES,
		refuse,
	);
	return validateAuthorizationDetails({
		details,
		resourceUrl: input.resourceUrl,
		resource: input.resource,
		allowedTypes: input.client.authorizationDetailsTypes,
		refuse,
	});
}
