import { GraphQLError } from 'graphql';
import { type MappedCode, remapped } from '../map-code';

/** `mapCode`'s shape, as `janusMaskError()` and `janusGraxia()` take it. */
export type MapCode = (
	code: string,
	error: GraphQLError,
) => MappedCode | undefined;

/** The errors this module made, so a result that passes two hooks is mapped once. */
const mapped = new WeakSet<GraphQLError>();

function remapErrors(errors: unknown, mapCode: MapCode): unknown {
	if (!Array.isArray(errors)) return errors;
	let changed = false;
	const next = errors.map((error) => {
		if (!(error instanceof GraphQLError) || mapped.has(error)) return error;
		const out = remapped(error, mapCode);
		if (out === error) return error;
		mapped.add(out);
		changed = true;
		return out;
	});
	return changed ? next : errors;
}

function remapEntries(entries: unknown, mapCode: MapCode): unknown {
	if (!Array.isArray(entries)) return entries;
	let changed = false;
	const next = entries.map((entry) => {
		const done = remapPayload(entry, mapCode);
		if (done !== entry) changed = true;
		return done;
	});
	return changed ? next : entries;
}

/**
 * One result, or one chunk of a stream, with `mapCode` applied to every
 * error it carries: the top-level `errors`, and those of each `incremental`
 * and `completed` entry of an incremental payload. Returns the value itself
 * when nothing was mapped, a copy otherwise; an error already mapped here is
 * left as it is, and so is any value that is not a result object.
 */
export function remapPayload(value: unknown, mapCode: MapCode): unknown {
	if (typeof value !== 'object' || value === null) return value;
	if (Symbol.asyncIterator in value) return value;
	const record = value as Record<string, unknown>;
	const out: Record<string, unknown> = {};
	let changed = false;
	for (const key of ['errors', 'incremental', 'completed'] as const) {
		if (!(key in record)) continue;
		const done =
			key === 'errors'
				? remapErrors(record[key], mapCode)
				: remapEntries(record[key], mapCode);
		if (done !== record[key]) {
			out[key] = done;
			changed = true;
		}
	}
	return changed ? { ...record, ...out } : value;
}
