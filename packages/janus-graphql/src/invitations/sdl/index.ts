import { acceptTypes } from './accept';
import { ownerOperations, ownerTypes } from './owner';

/**
 * The opt-in invitation SDL: put it beside your own type definitions when
 * people are invited into a scope (an organization, a team). It `extend`s your
 * `Query` and `Mutation`, and needs `janusTypeDefs` for its directives. The
 * same text ships as `graphql/janus-invitations.graphqls` — `sdl.spec.ts`
 * holds that the two are identical. Timestamps are ISO-8601 `String`s: no
 * scalar to collide with.
 *
 * ```ts
 * createSchema({ typeDefs: [janusTypeDefs, janusInvitationTypeDefs, typeDefs], resolvers });
 * ```
 */
export const janusInvitationTypeDefs: string = `${ownerTypes}

${acceptTypes}

${ownerOperations}
`;
