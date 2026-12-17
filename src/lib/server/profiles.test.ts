import { describe, expect, it } from 'vitest';
import { USERNAME_MAX_LENGTH } from '#lib/display';
import { usernameCandidate, usernameInput } from './profiles';

describe('username profile validation', () => {
	it('trims input for storage and case-insensitive uniqueness', () => {
		expect(usernameCandidate('  Mikael  ')).toEqual({ username: 'Mikael', normalized: 'mikael' });
	});

	it('rejects blank, oversized and control-character names at the boundary', () => {
		expect(usernameInput.safeParse({ username: '' }).success).toBe(false);
		expect(usernameInput.safeParse({ username: 'a'.repeat(USERNAME_MAX_LENGTH + 1) }).success).toBe(false);
		expect(usernameInput.safeParse({ username: 'bad\u0000name' }).success).toBe(false);
	});

	it('preserves ordinary names and punctuation-free spacing', () => {
		expect(usernameInput.parse({ username: '  Anna B ' })).toEqual({ username: 'Anna B' });
	});
});
