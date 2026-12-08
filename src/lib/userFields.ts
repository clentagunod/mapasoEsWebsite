import type { NameParts } from './personName';

/*
 * Readers for fields of users/{uid} that changed shape over time. Both the
 * signed-in profile and the admin user list go through these.
 */

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** Legal name parts, or undefined for accounts saved before names were split. */
export function readNameParts(data: Record<string, unknown>): NameParts | undefined {
  const parts = {
    firstName: text(data.firstName), middleName: text(data.middleName), middleInitial: text(data.middleInitial), lastName: text(data.lastName),
  };
  return parts.firstName && parts.lastName ? parts : undefined;
}

/** Monthly salary as typed by an admin, or undefined when not set. */
export function readSalary(data: Record<string, unknown>): string | undefined {
  return text(data.salary) || undefined;
}

/** Job title. Accounts saved before the rename store it as `rank`. */
export function readPosition(data: Record<string, unknown>): string | undefined {
  return text(data.position) || text(data.rank) || undefined;
}
