import { denial } from '@softistx/janus-graphql';
import { isOAuthBound } from '../../server/bound';
import type { OAuthBound } from '../../store/types';
import { badInput } from '../errors';
import type {
	OAuthGraphQLContext,
	OAuthResolversOptions,
	OAuthViewer,
} from './types';

/** The object `approveOAuthRequest` and `approveOAuthDeviceRequest` bind the grant to, checked against `oauthResolvers({ bound })`. */
export async function boundFor<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>['bound'],
	viewer: OAuthViewer,
	bound: OAuthBound | null | undefined,
	ctx: Ctx,
): Promise<OAuthBound | undefined> {
	if (bound === undefined || bound === null) {
		if (options?.required === true) {
			throw badInput('This consent must name the object it binds access to');
		}
		return undefined;
	}
	if (options === undefined) {
		throw badInput('This server does not bind access to an object');
	}
	if (!isOAuthBound(bound)) {
		throw badInput(
			'bound must be a type of 1 to 64 characters and an id of 1 to 200',
		);
	}
	const object = { type: bound.type, id: bound.id };
	if (!(await options.allowed(viewer, object, ctx))) throw denial('FORBIDDEN');
	return object;
}
