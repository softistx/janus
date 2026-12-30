/**
 * What a guarded field carries, so a schema derived from the guarded one can
 * be checked field by field: `mapSchema`, `extendSchema` and another guard
 * build a new schema from `toConfig()`, which keeps each field's
 * `extensions`. The key is private to this module, so only
 * `applyJanusDirectives()` writes it.
 */

import {
	type GraphQLFieldConfig,
	type GraphQLSchema,
	isObjectType,
} from 'graphql';
import { type FieldDirectives, readField } from './read';

type Field = GraphQLFieldConfig<unknown, unknown>;

const GUARD = Symbol('janus.guard');

interface Mark {
	/** The restrictions enforced, one entry per directive that applied. */
	readonly uses: ReadonlySet<string>;
	/** The field's resolvers before the guard: serving one of them skips it. */
	readonly unguarded: ReadonlySet<unknown>;
	/** Checked at subscribe, so `resolve` alone does not check freshness. */
	readonly subscribes: boolean;
}

/**
 * One string per restriction, with everything that decides what it refuses.
 * Where it was written is left out: the same restriction from another place is
 * already enforced.
 */
function usesOf({
	authenticated,
	fresh,
	permission,
}: FieldDirectives): string[] {
	return [
		...authenticated.map(({ types }) => ['authenticated', types]),
		...fresh.map(({ maxAge }) => ['fresh', maxAge]),
		// `onType` picks the default `id:`: `parent.id` rather than `args.id`.
		...permission.map(({ name, type, id, onDeny, onType }) => [
			'permission',
			name,
			type,
			id,
			onDeny,
			onType,
		]),
	].map((use) => JSON.stringify(use));
}

/** `field.extensions`, with the mark of the guard about to wrap `resolve` and `field.subscribe`. */
export function markedExtensions(
	field: Field,
	directives: FieldDirectives,
	resolve: unknown,
): Field['extensions'] {
	const previous = (field.extensions as { [GUARD]?: Mark } | undefined)?.[
		GUARD
	];
	const mark: Mark = {
		uses: new Set(usesOf(directives)),
		unguarded: new Set([
			...(previous?.unguarded ?? []),
			resolve,
			...(field.subscribe === undefined ? [] : [field.subscribe]),
		]),
		subscribes: field.subscribe !== undefined,
	};
	return { ...field.extensions, [GUARD]: mark };
}

/** Whether `field` still carries a guard that covers `uses`. */
function isGuarded(field: Field, uses: readonly string[]): boolean {
	const mark = (field.extensions as { [GUARD]?: Mark } | undefined)?.[GUARD];
	const { resolve, subscribe } = field;
	return (
		mark !== undefined &&
		uses.every((use) => mark.uses.has(use)) &&
		resolve !== undefined &&
		!mark.unguarded.has(resolve) &&
		(subscribe === undefined
			? !mark.subscribes
			: !mark.unguarded.has(subscribe))
	);
}

/**
 * The first object field, as `Type.field`, that a directive guards — read as
 * `applyJanusDirectives()` reads it — and that carries no guard covering it;
 * `null` when there is none.
 */
export function unguardedField(schema: GraphQLSchema): string | null {
	for (const type of Object.values(schema.getTypeMap())) {
		if (!isObjectType(type) || type.name.startsWith('__')) continue;
		for (const [name, field] of Object.entries(type.toConfig().fields)) {
			const uses = usesOf(readField(schema, field, name, type.name));
			if (uses.length > 0 && !isGuarded(field, uses)) {
				return `${type.name}.${name}`;
			}
		}
	}
	return null;
}
