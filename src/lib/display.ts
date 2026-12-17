export const USERNAME_MAX_LENGTH = 32;

/** A person's shared display name; email remains the compatibility fallback. */
export function displayName(
	person: { email: string | null; username?: string | null },
	userId: string
): string {
	return person.username || person.email || `Player ${userId.slice(0, 8)}`;
}
