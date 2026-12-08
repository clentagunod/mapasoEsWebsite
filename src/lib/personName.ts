/*
 * A staff member's legal name, kept as parts on users/{uid}. The composed
 * full name ("First M. Last") is stored as displayName/username, which the
 * rest of the portal reads. gscripts/AuditLog.gs applies the same rules on its side.
 */

export interface NameParts {
  firstName: string;
  /** Full middle name, e.g. "Dizon". Empty when none, or for accounts saved with only an initial. */
  middleName: string;
  /** Uppercase letters only, without the period (e.g. "D"). Follows middleName when there is one. */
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

/** "Dizon" → "D", "Dela Paz" → "DP": the first letter of each word. */
export const initialOf = (middleName: string) =>
  normalizeMiddleInitial(collapse(middleName).split(' ').map((word) => word.replace(/[^\p{L}]/gu, '').charAt(0)).join(''));

/** A middle name field that holds only an initial: "D", "D.", "MA." or "D.P.". */
const isInitialOnly = (value: string) => /^(\p{L}|\p{L}{1,3}\.|(\p{L}\.){1,3})$/u.test(value);

/** What the middle name field starts with: the full name, or "D." for accounts saved with only an initial. */
export const middleNameField = (parts: NameParts) => parts.middleName || (parts.middleInitial ? `${parts.middleInitial}.` : '');

/**
 * Trims every part and sets the initial from the middle name. An initial typed in the
 * middle name field stays an initial only; with no middle name, a stored initial is kept.
 */
export function cleanNameParts(parts: NameParts): NameParts {
  const middle = collapse(parts.middleName);
  const initialOnly = isInitialOnly(middle);
  return {
    firstName: collapse(parts.firstName),
    middleName: initialOnly ? '' : middle,
    middleInitial: !middle ? normalizeMiddleInitial(parts.middleInitial) : initialOnly ? normalizeMiddleInitial(middle) : initialOf(middle),
    lastName: collapse(parts.lastName),
  };
}

/** "Juan D. Dela Cruz", or "Juan Dela Cruz" without a middle name. */
export function composeFullName(parts: NameParts): string {
  const clean = cleanNameParts(parts);
  return [clean.firstName, clean.middleInitial && `${clean.middleInitial}.`, clean.lastName].filter(Boolean).join(' ');
}

/** The middle name as printed on forms: "DIZON", or "D." when only the initial is known. */
export function middleNameText(parts: NameParts): string {
  const name = parts.middleName.trim();
  if (name) return name.toUpperCase();
  return parts.middleInitial ? `${parts.middleInitial.toUpperCase()}.` : '';
}

/** The problem with the parts, or '' when they can be saved. Letters, spaces, periods, hyphens and apostrophes only. */
export function nameError(parts: NameParts): string {
  const clean = cleanNameParts(parts);
  const valid = /^[\p{L}][\p{L}\p{M} .'’-]*$/u;
  if (!clean.firstName || !clean.lastName) return 'Enter the first and last name.';
  if ([clean.firstName, clean.middleName, clean.lastName].some((part) => part.length > NAME_PART_MAX)) return `Each name can be up to ${NAME_PART_MAX} characters.`;
  if (!valid.test(clean.firstName) || !valid.test(clean.lastName) || (clean.middleName && !valid.test(clean.middleName))) {
    return 'Names can contain only letters, spaces, periods, hyphens and apostrophes.';
  }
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
  if (words.length < 2) return { firstName: words[0] ?? '', middleName: '', middleInitial: '', lastName: '' };
  const lastName = words.pop()!;
  const candidate = words.length > 1 ? words[words.length - 1] : '';
  const isInitial = /^[\p{L}]{1,3}\.$/u.test(candidate) || /^[\p{L}]$/u.test(candidate);
  if (isInitial) words.pop();
  return { firstName: words.join(' '), middleName: '', middleInitial: isInitial ? normalizeMiddleInitial(candidate) : '', lastName };
}
