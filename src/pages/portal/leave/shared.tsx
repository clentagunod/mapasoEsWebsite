import { useEffect, useRef } from 'react';
import type { UserProfile } from '../../../features/auth/types';
import type { LeaveApplication, LeaveStatus } from '../../../features/leave/types';

/** Who a leave record can belong to: a managed staff account or the signed-in user. */
export type LeavePerson = Pick<UserProfile, 'uid' | 'displayName' | 'rank'>;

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
