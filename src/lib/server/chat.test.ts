import { describe, expect, it } from 'vitest';
import { CHAT_HISTORY_TTL_MS, chatHistoryCutoff } from './chat';

describe('chat history retention', () => {
	it('sets the cutoff exactly one hour back', () => {
		const now = new Date('2026-12-17T12:30:00.000Z');
		expect(CHAT_HISTORY_TTL_MS).toBe(3_600_000);
		expect(chatHistoryCutoff(now).toISOString()).toBe('2026-12-17T11:30:00.000Z');
	});
});
