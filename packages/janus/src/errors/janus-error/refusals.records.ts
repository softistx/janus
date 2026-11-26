import { JanusError } from './base';

/** A cursor this store did not mint, or one for another ordering. */
export class InvalidCursorError extends JanusError {
	override name = 'InvalidCursorError';
	override readonly code = 'INVALID_CURSOR' as const;
}

/**
 * A cursor replayed against a filter other than the one it was issued for
 * (another scope, status, role, ref or order). Refused, never read as a page
 * of the other list.
 */
export class CursorFilterMismatchError extends JanusError {
	override name = 'CursorFilterMismatchError';
	override readonly code = 'CURSOR_FILTER_MISMATCH' as const;
}

/** The wired store does not implement the optional capability asked for. */
export class UnsupportedError extends JanusError {
	override name = 'UnsupportedError';
	override readonly code = 'UNSUPPORTED' as const;
}

/** A permission check walked deeper than `maxDepth` without an answer. */
export class PermissionDepthError extends JanusError {
	override name = 'PermissionDepthError';
	override readonly code = 'PERMISSION_DEPTH' as const;
}
