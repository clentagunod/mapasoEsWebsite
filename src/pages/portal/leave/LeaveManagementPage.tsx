import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Icon, type IconName } from '../../../components/ui/Icon';
import { PageTemplate } from '../../../components/ui/PageTemplate';
import { useAuth } from '../../../features/auth/AuthContext';
import {
  LEAVE_STATUSES, hasVacationLeave, leaveGroupLabel, type LeaveApplication, type LeaveCardEntry, type LeaveStatus,
} from '../../../features/leave/types';
import { listManagedUsers } from '../../../lib/adminService';
import { buildLedger, formatDay, formatRange } from '../../../lib/leaveCredits';
import { cancelLeaveApplication, deleteLeaveApplication, deleteLeaveCardEntry } from '../../../lib/leaveStore';
import { usePortalPreferences } from '../../../lib/usePortalPreferences';
import { errorText } from '../documents/shared';
import { LeaveActionDialog } from './LeaveActionDialog';
import { LeaveCardEntryPanel } from './LeaveCardEntryPanel';
import { LeaveCardPrint } from './LeaveCardPrint';
import { LeaveCardTable } from './LeaveCardTable';
import { LeaveFormDialog } from './LeaveFormDialog';
import { LeaveFormPrint } from './LeaveFormPrint';
import { LeaveSettingsDialog } from './LeaveSettingsDialog';
import { PrintLayer } from './PrintLayer';
import { SignatoriesPanel } from './SignatoriesPanel';
import { auditCardEntry, auditLeave } from './leaveAudit';
import { byNewest, useLeaveData } from './useLeaveData';
import { daysText, leaveTypeText, StatusTag, type LeavePerson } from './shared';

type Tab = 'applications' | 'cards' | 'signatories';
type PrintJob = { kind: 'form'; application: LeaveApplication } | { kind: 'card'; uid: string };

export function LeaveManagementPage() {
  const auth = useAuth();
  const profile = auth.status === 'signedIn' ? auth.profile : null;
  const isAdmin = profile?.role === 'school_admin' || profile?.role === 'developer';
  const data = useLeaveData(profile, isAdmin);
  const { preferences } = usePortalPreferences(profile?.uid);
  const { applications, entries, signatories, profileOf, balancesOf } = data;

  const [params, setParams] = useSearchParams();
  const requestedTab = params.get('tab');
  const tab: Tab = requestedTab === 'cards' || (requestedTab === 'signatories' && isAdmin) ? requestedTab : 'applications';
  const staffParam = params.get('staff') ?? '';
  /** Application whose row is highlighted on the leave card, set by the leave card button. */
  const focusLeaveId = tab === 'cards' ? params.get('leave') ?? '' : '';

  const [staff, setStaff] = useState<LeavePerson[]>([]);
  const [staffError, setStaffError] = useState('');
  const [notice, setNotice] = useState('');
  /** Offered as "Open leave card" in the notice after an approval. */
  const [noticeLeave, setNoticeLeave] = useState<LeaveApplication | null>(null);
  const [actionError, setActionError] = useState('');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  // null until the user picks one here, so the saved preference applies once it loads.
  const [statusChoice, setStatusChoice] = useState<LeaveStatus | '' | null>(null);
  const statusFilter = statusChoice ?? preferences.leaveStatusFilter;
  const pageSize = preferences.leavePageSize;
  const [extraRows, setExtraRows] = useState(0);
  const limit = pageSize + extraRows;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LeaveApplication | null>(null);
  const [formStaffUid, setFormStaffUid] = useState<string | undefined>();
  const [actionTarget, setActionTarget] = useState<LeaveApplication | null>(null);
  const [decision, setDecision] = useState<'Approved' | 'Disapproved'>('Approved');
  const [settingsUid, setSettingsUid] = useState('');
  const [editingEntry, setEditingEntry] = useState<LeaveCardEntry | null>(null);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    listManagedUsers()
      .then((users) => setStaff(users
        .filter((user) => user.role === 'teacher' || user.role === 'school_admin')
        .sort((a, b) => a.displayName.localeCompare(b.displayName))))
      .catch((err) => setStaffError(errorText(err, 'Could not load the staff list.')));
  }, [isAdmin]);

  const people: LeavePerson[] = isAdmin ? staff : profile ? [profile] : [];
  const personOf = (uid: string) => people.find((person) => person.uid === uid);
  // Admins pick whose card to view; staff always see their own.
  const cardUid = isAdmin ? (people.some((person) => person.uid === staffParam) ? staffParam : people[0]?.uid ?? '') : profile?.uid ?? '';

  /** Changing the tab or the person also drops the highlighted leave. */
  function setParam(key: 'tab' | 'staff', value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value); else next.delete(key);
      next.delete('leave');
      return next;
    }, { replace: true });
  }

  /** Opens the staff member's leave card with this leave's row highlighted. One update, so no param is lost. */
  function openCard(application: LeaveApplication) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('tab', 'cards'); next.set('staff', application.staffUid); next.set('leave', application.id);
      return next;
    });
    setEditingEntry(null); setNoticeLeave(null);
  }

  function say(message: string) { setNotice(message); setNoticeLeave(null); setActionError(''); }

  const filtered = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    return applications
      .filter((item) => (!statusFilter || item.status === statusFilter)
        && (!isAdmin || !staffParam || tab !== 'applications' || item.staffUid === staffParam)
        && (!term || [item.staffName, leaveTypeText(item), item.position, item.status].some((value) => value.toLowerCase().includes(term))))
      .sort(byNewest);
  }, [applications, statusFilter, deferredSearch, isAdmin, staffParam, tab]);

  const cardRows = useMemo(
    () => (cardUid ? buildLedger(profileOf(cardUid), applications, entries) : []),
    [cardUid, profileOf, applications, entries],
  );

  if (!profile) return null;

  function openForm(application: LeaveApplication | null, staffUid?: string) {
    setEditing(application); setFormStaffUid(staffUid); setFormOpen(true);
  }

  function decide(application: LeaveApplication, value: 'Approved' | 'Disapproved') {
    setDecision(value); setActionTarget(application);
  }

  async function remove(application: LeaveApplication) {
    if (!window.confirm(`Delete the ${leaveTypeText(application)} of ${application.staffName} (${formatRange(application.from, application.to)})? This cannot be undone.`)) return;
    try {
      await deleteLeaveApplication(application.id);
      auditLeave('LEAVE_DELETE', application, application);
      say('Leave application deleted.');
    }
    catch (err) { setActionError(errorText(err, 'Could not delete the application.')); }
  }

  async function cancel(application: LeaveApplication) {
    if (!window.confirm(`Cancel your ${leaveTypeText(application)} for ${formatRange(application.from, application.to)}?`)) return;
    try {
      await cancelLeaveApplication(application.id);
      auditLeave('LEAVE_CANCEL', { ...application, status: 'Cancelled' }, application);
      say('Leave application cancelled.');
    }
    catch (err) { setActionError(errorText(err, 'Could not cancel the application.')); }
  }

  async function removeEntry(entryId: string) {
    const entry = entries.find((item) => item.id === entryId);
    if (!entry || !window.confirm(`Delete the row “${entry.particulars}” (${formatDay(entry.date)}) from the leave card?`)) return;
    try {
      await deleteLeaveCardEntry(entry);
      auditCardEntry('LEAVE_CARD_DELETE', entryId, entry, personOf(entry.staffUid)?.displayName ?? '', entry);
      if (editingEntry?.id === entryId) setEditingEntry(null);
      say('Leave card row deleted.');
    } catch (err) { setActionError(errorText(err, 'Could not delete the row.')); }
  }

  const tabs: { id: Tab; label: string; icon: IconName }[] = [
    { id: 'applications', label: isAdmin ? 'Applications' : 'My applications', icon: 'file' },
    { id: 'cards', label: isAdmin ? 'Leave cards' : 'My leave card', icon: 'calendar' },
    ...(isAdmin ? [{ id: 'signatories' as const, label: 'Signatories', icon: 'users' as const }] : []),
  ];

  const error = data.error || staffError;
  const cardPerson = personOf(cardUid);
  const cardProfile = cardUid ? profileOf(cardUid) : null;
  const settingsPerson = settingsUid ? personOf(settingsUid) : undefined;
  // The leave opened from the applications list, when it belongs to the card shown.
  const focusLeave = focusLeaveId ? applications.find((item) => item.id === focusLeaveId && item.staffUid === cardUid) : undefined;
  const focusOnCard = Boolean(focusLeave && cardRows.some((row) => row.source === 'leave' && row.refId === focusLeave.id));

  const applicationsPanel = (
    <section className="panel" role="tabpanel" id="panel-applications" aria-labelledby="tab-applications">
      <div className="leave-toolbar">
        {isAdmin && (
          <label className="input-icon hr-search">
            <Icon name="users" size={17} />
            <span className="sr-only">Search applications</span>
            <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setExtraRows(0); }} placeholder="Search name or type" />
          </label>
        )}
        <label className="leave-filter">
          <span className="sr-only">Status</span>
          <select value={statusFilter} onChange={(event) => { setStatusChoice(event.target.value as LeaveStatus | ''); setExtraRows(0); }}>
            <option value="">All statuses</option>
            {LEAVE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        {isAdmin && staffParam && (
          <span className="tag leave-filter-chip">
            {personOf(staffParam)?.displayName ?? 'One staff member'}
            <button type="button" onClick={() => setParam('staff', '')}><Icon name="close" size={14} label="Show everyone" /></button>
          </span>
        )}
      </div>

      {data.loading ? (
        <p className="panel-empty"><span className="spinner spinner-small" aria-hidden="true" /> Loading leave applications…</p>
      ) : filtered.length ? (
        <>
          <div className="table-scroll">
            <table className="leave-table">
              <thead>
                <tr>
                  <th scope="col">Filed</th>
                  {isAdmin && <th scope="col">Staff</th>}
                  <th scope="col">Type</th>
                  <th scope="col">Dates</th>
                  <th scope="col" className="num">Days</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, limit).map((item) => (
                  <tr key={item.id}>
                    <td className="nowrap">{formatDay(item.dateFiled)}</td>
                    {isAdmin && <td><strong>{item.staffName}</strong><small className="muted leave-cell-sub">{leaveGroupLabel(item.group)} form</small></td>}
                    <td>{leaveTypeText(item)}</td>
                    <td>{item.inclusiveDates || formatRange(item.from, item.to)}</td>
                    <td className="num">{daysText(item.days)}</td>
                    <td><StatusTag status={item.status} /></td>
                    <td>
                      <div className="row-actions">
                        {isAdmin && item.status === 'Pending' && (
                          <>
                            <button className="button button-small button-soft" type="button" onClick={() => decide(item, 'Approved')}>Approve</button>
                            <button className="button button-small button-outline" type="button" onClick={() => decide(item, 'Disapproved')}>Disapprove</button>
                          </>
                        )}
                        {isAdmin && (
                          <button className="icon-button" type="button" onClick={() => openCard(item)} title="Open leave card">
                            <Icon name="calendar" size={17} label={`Open the leave card of ${item.staffName} at ${leaveTypeText(item)}, ${formatRange(item.from, item.to)}`} />
                          </button>
                        )}
                        <button className="icon-button" type="button" onClick={() => setPrintJob({ kind: 'form', application: item })} title="Print CS Form 6">
                          <Icon name="printer" size={17} label={`Print form for ${item.staffName}, ${leaveTypeText(item)}`} />
                        </button>
                        {isAdmin && (
                          <>
                            <button className="icon-button" type="button" onClick={() => openForm(item)} title="Edit">
                              <Icon name="edit" size={17} label={`Edit ${leaveTypeText(item)} of ${item.staffName}`} />
                            </button>
                            <button className="icon-button icon-button-danger" type="button" onClick={() => void remove(item)} title="Delete">
                              <Icon name="trash" size={17} label={`Delete ${leaveTypeText(item)} of ${item.staffName}`} />
                            </button>
                          </>
                        )}
                        {!isAdmin && item.status === 'Pending' && (
                          <button className="button button-small button-outline" type="button" onClick={() => void cancel(item)}>Cancel</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > limit && (
            <button className="button button-outline leave-more" type="button" onClick={() => setExtraRows((value) => value + pageSize)}>
              Show more ({filtered.length - limit} left)
            </button>
          )}
        </>
      ) : (
        <p className="panel-empty">
          {applications.length ? 'No applications match the filters.' : isAdmin ? 'No leave applications yet. Use “File leave” to add one.' : 'You have not filed any leave yet.'}
        </p>
      )}
    </section>
  );

  const cardsPanel = (
    <div className="leave-cards" role="tabpanel" id="panel-cards" aria-labelledby="tab-cards">
      <section className="panel">
        <header className="panel-header">
          <div className="leave-card-heading">
            {isAdmin ? (
              <label className="field">
                <span>Staff member</span>
                <select value={cardUid} onChange={(event) => { setParam('staff', event.target.value); setEditingEntry(null); }}>
                  {people.map((person) => <option key={person.uid} value={person.uid}>{person.displayName}</option>)}
                </select>
              </label>
            ) : (
              <h3>{profile.displayName}</h3>
            )}
            {cardProfile && (
              <p className="muted">
                {leaveGroupLabel(cardProfile.group)} form
                {cardProfile.creditAsOf ? ` · balance from ${formatDay(cardProfile.creditAsOf)}` : ' · no starting balance set'}
              </p>
            )}
          </div>
          <div className="panel-tools">
            {isAdmin && cardUid && (
              <button className="button button-small button-outline" type="button" onClick={() => setSettingsUid(cardUid)}>
                <Icon name="settings" size={16} /> Leave settings
              </button>
            )}
            <button className="button button-small" type="button" disabled={!cardUid} onClick={() => setPrintJob({ kind: 'card', uid: cardUid })}>
              <Icon name="printer" size={16} /> Print card
            </button>
          </div>
        </header>
        {cardProfile && (
          <dl className="leave-balances">
            {hasVacationLeave(cardProfile.group) && <div><dt>Vacation Leave</dt><dd>{daysText(balancesOf(cardUid).vl)}<small> days</small></dd></div>}
            <div><dt>Sick Leave</dt><dd>{daysText(balancesOf(cardUid).sl)}<small> days</small></dd></div>
          </dl>
        )}
        {!data.loading && focusLeave && !focusOnCard && (
          <p className="alert alert-info" role="status">
            <Icon name="info" size={18} />
            <span>
              {leaveTypeText(focusLeave)} ({focusLeave.inclusiveDates || formatRange(focusLeave.from, focusLeave.to)}){' '}
              {focusLeave.status === 'Approved'
                ? 'is approved but not on the card yet. The card lists approved leave from the starting balance date up to today.'
                : `is ${focusLeave.status.toLowerCase()}. Only approved leave is posted on the leave card.`}
              {focusLeave.status === 'Pending' && ' Approve it from the Applications tab first.'}
            </span>
          </p>
        )}
        {data.loading ? (
          <p className="panel-empty"><span className="spinner spinner-small" aria-hidden="true" /> Loading the leave card…</p>
        ) : !cardUid ? (
          <p className="panel-empty">No staff accounts yet.</p>
        ) : (
          <div className="table-scroll">
            <LeaveCardTable
              rows={cardRows}
              highlightRefId={focusLeaveId || undefined}
              showVacation={Boolean(cardProfile && hasVacationLeave(cardProfile.group))}
              onEditEntry={isAdmin ? (id) => setEditingEntry(entries.find((item) => item.id === id) ?? null) : undefined}
              onDeleteEntry={isAdmin ? (id) => void removeEntry(id) : undefined}
            />
          </div>
        )}
        {!isAdmin && <p className="field-hint">Your leave card is kept by the school administrator. Ask them about any correction.</p>}
      </section>
      {isAdmin && cardUid && cardProfile && (
        <LeaveCardEntryPanel
          staffUid={cardUid}
          staffName={cardPerson?.displayName ?? ''}
          showVacation={hasVacationLeave(cardProfile.group)}
          editing={editingEntry?.staffUid === cardUid ? editingEntry : null}
          actorUid={profile.uid}
          onCancelEdit={() => setEditingEntry(null)}
          onSaved={say}
        />
      )}
    </div>
  );

  return (
    <PageTemplate
      title="Leave Management"
      description={isAdmin ? 'Leave applications, leave cards and the CS Form 6 signatories.' : 'File leave, follow its status and view your leave card.'}
      actions={(
        <button className="button" type="button" onClick={() => openForm(null, staffParam || undefined)} disabled={isAdmin && !people.length}>
          <Icon name="plus" size={18} /> File leave
        </button>
      )}
    >
      <div className="documents">
        {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
        {actionError && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{actionError}</span></p>}
        {notice && (
          <p className="alert alert-success" role="status">
            <Icon name="check" size={18} /><span>{notice}</span>
            {noticeLeave && (
              <button className="button button-small button-outline" type="button" onClick={() => openCard(noticeLeave)}>
                <Icon name="calendar" size={16} /> Open leave card
              </button>
            )}
            <button className="icon-button" type="button" onClick={() => { setNotice(''); setNoticeLeave(null); }}><Icon name="close" size={16} label="Dismiss" /></button>
          </p>
        )}

        <div className="tabs" role="tablist" aria-label="Leave management sections">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`panel-${item.id}`}
              className={tab === item.id ? 'tab active' : 'tab'}
              onClick={() => setParam('tab', item.id === 'applications' ? '' : item.id)}
            >
              <Icon name={item.icon} size={17} /> {item.label}
            </button>
          ))}
        </div>

        {tab === 'applications' && applicationsPanel}
        {tab === 'cards' && cardsPanel}
        {tab === 'signatories' && isAdmin && (
          <div role="tabpanel" id="panel-signatories" aria-labelledby="tab-signatories">
            <SignatoriesPanel signatories={signatories} actorUid={profile.uid} onSaved={say} />
          </div>
        )}
      </div>

      <LeaveFormDialog
        open={formOpen}
        people={people}
        staffUid={formStaffUid}
        editing={editing}
        isAdmin={isAdmin}
        actor={profile}
        data={data}
        onSaved={say}
        onClose={() => { setFormOpen(false); setEditing(null); }}
      />
      <LeaveActionDialog
        application={actionTarget}
        decision={decision}
        actor={profile}
        data={data}
        onSaved={(message) => {
          say(message);
          // Offer the card right after an approval, where the admin posts any follow-up rows.
          if (decision === 'Approved' && actionTarget) setNoticeLeave(actionTarget);
        }}
        onClose={() => setActionTarget(null)}
      />
      {settingsPerson && (
        <LeaveSettingsDialog
          key={settingsPerson.uid}
          person={settingsPerson}
          profile={profileOf(settingsPerson.uid)}
          actorUid={profile.uid}
          onSaved={say}
          onClose={() => setSettingsUid('')}
        />
      )}

      {printJob?.kind === 'form' && (
        <PrintLayer title={`Leave application - ${printJob.application.staffName}`} orientation="portrait" onDone={() => setPrintJob(null)}>
          <LeaveFormPrint application={printJob.application} signatories={signatories} />
        </PrintLayer>
      )}
      {printJob?.kind === 'card' && personOf(printJob.uid) && (
        <PrintLayer title={`Leave card - ${personOf(printJob.uid)!.displayName}`} orientation="landscape" onDone={() => setPrintJob(null)}>
          <LeaveCardPrint
            person={personOf(printJob.uid)!}
            profile={profileOf(printJob.uid)}
            rows={buildLedger(profileOf(printJob.uid), applications, entries)}
            signatories={signatories}
          />
        </PrintLayer>
      )}
    </PageTemplate>
  );
}
