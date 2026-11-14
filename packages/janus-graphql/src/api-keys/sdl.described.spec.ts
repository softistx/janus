import { describe, expect, it } from 'bun:test';
import { type ASTNode, parse } from 'graphql';
import { apiKeysTypeDefs } from './index';

/** Every coordinate of the SDL (type, field, argument, enum value) that has no description. */
function undescribed(sdl: string): string[] {
	const missing: string[] = [];
	const has = (node: ASTNode) =>
		'description' in node && Boolean(node.description);
	for (const def of parse(sdl).definitions) {
		if (!('name' in def) || !def.name) continue;
		const type = def.name.value;
		const isExtension = def.kind.endsWith('Extension');
		if (!isExtension && !has(def)) missing.push(type);
		if ('fields' in def) {
			for (const field of def.fields ?? []) {
				if (!has(field)) missing.push(`${type}.${field.name.value}`);
				if ('arguments' in field) {
					for (const arg of field.arguments ?? []) {
						if (!has(arg))
							missing.push(`${type}.${field.name.value}(${arg.name.value}:)`);
					}
				}
			}
		}
		if ('values' in def) {
			for (const value of def.values ?? []) {
				if (!has(value)) missing.push(`${type}.${value.name.value}`);
			}
		}
	}
	return missing;
}

describe('apiKeysTypeDefs descriptions', () => {
	it('describes every type, field, argument and enum value', () => {
		expect(undescribed(apiKeysTypeDefs)).toEqual([]);
	});

	it('says createApiKey needs a recent step-up', () => {
		expect(apiKeysTypeDefs).toContain('Needs a recent step-up.');
	});

	it('detects a missing description', () => {
		expect(undescribed('type A { a(x: Int): Int }')).toEqual([
			'A',
			'A.a',
			'A.a(x:)',
		]);
	});
});
