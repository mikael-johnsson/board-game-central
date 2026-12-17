import { describe, expect, it } from 'vitest';
import { displayName } from './display';

describe('displayName', () => {
	it('prefers username, then email, then a stable local fallback', () => {
		const userId = '00000000-0000-4000-8000-000000000001';
		expect(displayName({ username: 'Mikael', email: 'mikael@example.test' }, userId)).toBe('Mikael');
		expect(displayName({ username: null, email: 'mikael@example.test' }, userId)).toBe('mikael@example.test');
		expect(displayName({ username: null, email: null }, userId)).toBe('Player 00000000');
	});
});
