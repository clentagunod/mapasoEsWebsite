/*
 * A staff member's legal name, kept as parts on users/{uid}. The composed
 * full name is stored as displayName/username, which the rest of the portal
 * reads. gscripts/AuditLog.gs applies the same rules on its side.
 */

export interface NameParts {
  firstName: string;
  /** Uppercase letters only, without the period (e.g. "D"). Empty when none. */
  middleInitial: string;
  lastName: string;
}

export const NAME_PART_MAX = 60;
export const MIDDLE_INITIAL_MAX = 3;

const collapse = (value: string) => value.replace(/\s+/g, ' ').trim();

/** "d." → "D", "ma" → "MA". Anything other than letters is dropped. */
export function normalizeMiddleInitial(value: string): string {
  return value.replace(/[^\p{L}]/gu, '').toUpperCase().slice(0, MIDDLE_INITIAL_MAX);
}

export function cleanNameParts(parts: NameParts): NameParts {
  return {
    firstName: collapse(parts.firstName),
    middleInitial: normalizeMiddleInitial(parts.middleInitial),
    lastName: collapse(parts.lastName),
  };
}

/** "Juan D. Dela Cruz", or "Juan Dela Cruz" without a middle initial. */
export function composeFullName(parts: NameParts): string {
  const clean = cleanNameParts(parts);
  return [clean.firstName, clean.middleInitial && `${clean.middleInitial}.`, clean.lastName].filter(Boolean).join(' ');
}

/** The problem with the parts, or '' when they can be saved. Letters, spaces, periods, hyphens and apostrophes only. */
export function nameError(parts: NameParts): string {
  const clean = cleanNameParts(parts);
  const valid = /^[\p{L}][\p{L}\p{M} .'’-]*$/u;
  if (!clean.firstName || !clean.lastName) return 'Enter the first and last name.';
  if (clean.firstName.length > NAME_PART_MAX || clean.lastName.length > NAME_PART_MAX) return `Each name can be up to ${NAME_PART_MAX} characters.`;
  if (!valid.test(clean.firstName) || !valid.test(clean.lastName)) return 'Names can contain only letters, spaces, periods, hyphens and apostrophes.';
  if (/[^\p{L}.\s]/u.test(parts.middleInitial)) return 'The middle initial can contain only letters.';
  return '';
}

/**
 * A best guess for accounts saved before names were split: the last word is
 * the last name, a lone 1–3 letter word with an optional period before it is
 * the middle initial, and the rest is the first name. "Dela Cruz"-style
 * surnames cannot be detected, so an admin should check the result.
 */
export function guessNameParts(fullName: string): NameParts {
  const words = collapse(fullName).split(' ').filter(Boolean);
  if (words.length < 2) return { firstName: words[0] ?? '', middleInitial: '', lastName: '' };
  const lastName = words.pop()!;
  const candidate = words.length > 1 ? words[words.length - 1] : '';
  const isInitial = /^[\p{L}]{1,3}\.$/u.test(candidate) || /^[\p{L}]$/u.test(candidate);
  if (isInitial) words.pop();
  return { firstName: words.join(' '), middleInitial: isInitial ? normalizeMiddleInitial(candidate) : '', lastName };
}
