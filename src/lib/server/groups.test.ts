import { describe, expect, it } from 'vitest';
import { generateInviteCode, INVITE_CODE_LENGTH } from './groups';

describe('generateInviteCode', () => {
	it('uses the unambiguous alphabet only', () => {
		const code = generateInviteCode();
		expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$/);
	});

	it('has the documented length', () => {
		expect(generateInviteCode()).toHaveLength(INVITE_CODE_LENGTH);
	});

	it('maps a fixed random buffer deterministically', () => {
		expect(generateInviteCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]))).toBe('ABCDEFGH');
		expect(generateInviteCode(new Uint8Array([30, 30, 30, 30, 30, 30, 30, 30]))).toBe('99999999');
		expect(generateInviteCode(new Uint8Array([31, 30]))).toBe('A9'); // wraps modulo, like real random bytes
	});
});
