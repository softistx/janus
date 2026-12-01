/** The back-channel logout fields of a new client. */

import { backchannelUriProblem } from '../backchannel';
import type { OAuthNewClient } from './index';

/** `backchannelLogoutUri` and `backchannelLogoutSessionRequired`, a `TypeError` for either that is wrong. */
export function checkBackchannel(client: OAuthNewClient): void {
	if (client.backchannelLogoutUri !== undefined) {
		const problem = backchannelUriProblem(client.backchannelLogoutUri);
		if (problem !== null) {
			throw new TypeError(`createClient: backchannelLogoutUri ${problem}`);
		}
	}
	const required = client.backchannelLogoutSessionRequired;
	if (required !== undefined && typeof required !== 'boolean') {
		throw new TypeError(
			'createClient: backchannelLogoutSessionRequired must be a boolean',
		);
	}
	if (required === true && client.backchannelLogoutUri === undefined) {
		throw new TypeError(
			'createClient: backchannelLogoutSessionRequired needs backchannelLogoutUri',
		);
	}
}
