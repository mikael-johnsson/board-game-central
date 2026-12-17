import { describe, expect, it } from 'vitest';
import { citationSourceRequest, citationSourceId } from './citations';

describe('citation source identity', () => {
	it('selects the source id by citation kind', () => {
		expect(citationSourceId({ kind: 'official', sourceChunkId: 'chunk-id' } as never)).toBe('chunk-id');
		expect(citationSourceId({ kind: 'house', sourceHouseRuleId: 'rule-id' } as never)).toBe('rule-id');
	});

	it('does not expose a toggle for legacy citations with no source id', () => {
		expect(citationSourceId({ kind: 'official' } as never)).toBeNull();
		expect(citationSourceId({ kind: 'house' } as never)).toBeNull();
	});

	it('accepts only known source kinds and UUIDs', () => {
		const id = '00000000-0000-4000-8000-000000000001';
		expect(citationSourceRequest.safeParse({ kind: 'official', sourceId: id }).success).toBe(true);
		expect(citationSourceRequest.safeParse({ kind: 'house', sourceId: id }).success).toBe(true);
		expect(citationSourceRequest.safeParse({ kind: 'public', sourceId: id }).success).toBe(false);
		expect(citationSourceRequest.safeParse({ kind: 'official', sourceId: 'not-a-uuid' }).success).toBe(false);
	});
});
