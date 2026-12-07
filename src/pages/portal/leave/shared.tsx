import { useEffect, useRef } from 'react';
import type { UserProfile } from '../../../features/auth/types';
import { groupFromPosition, type LeaveApplication, type LeaveGroup, type LeaveProfile, type LeaveStatus } from '../../../features/leave/types';
import { guessNameParts, type NameParts } from '../../../lib/personName';

/** Who a leave record can belong to: a managed staff account or the signed-in user. */
export type LeavePerson = Pick<UserProfile, 'uid' | 'displayName' | 'position' | 'salary' | 'nameParts'>;

/** The form saved in the person's leave settings, or a guess from their position when none is saved yet. */
export const leaveGroupOf = (person: LeavePerson | undefined, profile: LeaveProfile): LeaveGroup =>
  profile.updatedAt ? profile.group : groupFromPosition(person?.position);

/** The stored name parts, or a guess from the full name for accounts saved before the split. */
export const namePartsOf = (person: LeavePerson | undefined): NameParts =>
  person?.nameParts ?? guessNameParts(person?.displayName ?? '');

const STATUS_CLASS: Record<LeaveStatus, string> = {
  Pending: 'tag tag-accent',
  Approved: 'tag tag-success',
  Disapproved: 'tag tag-danger',
  Cancelled: 'tag tag-muted',
};

export function StatusTag({ status }: { status: LeaveStatus }) {
  return <span className={STATUS_CLASS[status]}>{status}</span>;
}

/** The type as people read it: "Others" shows what was typed instead. */
export const leaveTypeText = (application: Pick<LeaveApplication, 'type' | 'othersType'>) =>
  application.type === 'Others' ? application.othersType || 'Others' : application.type;

/** Days to two decimals without trailing zeros, e.g. 1.25 or 2. */
export const daysText = (value: number) => String(Math.round(value * 100) / 100);

/** Opens and closes a native <dialog> to match `open`. */
export function useModalDialog(open: boolean) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return dialog;
}
