import { denial, requireUser } from '@softistx/janus-graphql';
import type { AuthorizationView } from '../../server/authorize';
import type { OAuthGrantView } from '../../server/grants';
import { detailsJson } from './details';
import type {
	OAuthGraphQLContext,
	OAuthGraphQLServer,
	OAuthResolversOptions,
	OAuthViewer,
} from './types';

interface Scope {
	readonly name: string;
	readonly label: string;
}

/** The `OAuthClient` of the schema, from a client id and its name. */
export function clientOf(id: string, name: string | null) {
	const url = httpUrl(id);
	return {
		id,
		name: name ?? id,
		url: url?.href ?? null,
		host: url?.host ?? null,
	};
}

function httpUrl(value: string): URL | null {
	try {
		const url = new URL(value);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
	} catch {
		return null;
	}
}

/** What the query, mutation and admin resolvers share, built from the options once. */
export function resolverKit<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
) {
	const { oauth, userType, scopeLabels = {}, ownsRequest, admin } = options;
	const serverOf = async (ctx: Ctx): Promise<OAuthGraphQLServer> =>
		typeof oauth === 'function' ? await oauth(ctx) : oauth;
	const label = (name: string): Scope => ({
		name,
		label: scopeLabels[name] ?? name,
	});
	const viewerOf = (ctx: Ctx): Promise<OAuthViewer> =>
		requireUser(ctx, userType === undefined ? {} : { type: userType });
	const pending = async (
		server: OAuthGraphQLServer,
		viewer: OAuthViewer,
		id: string,
		ctx: Ctx,
	): Promise<AuthorizationView> => {
		const found = await server.request(id);
		if (
			found === null ||
			(ownsRequest !== undefined && !(await ownsRequest(viewer, found, ctx)))
		) {
			throw denial('NOT_FOUND', 'The authorization request was not found');
		}
		return found;
	};
	const appOf = (grant: OAuthGrantView) => ({
		id: grant.id,
		client: clientOf(grant.clientId, grant.clientName),
		resource: grant.resource,
		scopes: grant.scopes.map(label),
		createdAt: grant.createdAt.toISOString(),
		updatedAt: grant.updatedAt.toISOString(),
		bound: grant.bound,
		authorizationDetails: detailsJson(grant.authorizationDetails),
		detailsUnreadable: grant.detailsUnreadable === true,
	});
	const adminOf = async (ctx: Ctx, userId: string): Promise<void> => {
		const viewer = await viewerOf(ctx);
		if (admin === undefined || !(await admin(viewer, { userId }, ctx))) {
			throw denial('FORBIDDEN');
		}
	};
	return { label, viewerOf, pending, appOf, adminOf, serverOf };
}

/** What `resolverKit` answers. */
export type ResolverKit<Ctx extends OAuthGraphQLContext> = ReturnType<
	typeof resolverKit<Ctx>
>;
