import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Icon } from '../../../components/ui/Icon';
import { PageTemplate } from '../../../components/ui/PageTemplate';
import { useAuth } from '../../../features/auth/AuthContext';
import { PROPERTY_CONDITIONS, PROPERTY_SOURCES, PROPERTY_STATUSES, propertyStatusLabel, type PropertyItem } from '../../../features/property/types';
import { today } from '../../../lib/leaveCredits';
import { exportPropertyRegister } from '../../../lib/propertyExcel';
import { SEARCH_FIELDS, type PropertyFilters } from '../../../lib/propertySearch';
import { deletePropertyItems } from '../../../lib/propertyStore';
import { errorText } from '../documents/shared';
import { PrintLayer } from '../leave/PrintLayer';
import { DisposeDialog } from './DisposeDialog';
import { IcsPrint } from './IcsPrint';
import { ImportDialog } from './ImportDialog';
import { ItemDetailsDialog } from './ItemDetailsDialog';
import { ItemFormDialog } from './ItemFormDialog';
import { LinkHoldersDialog } from './LinkHoldersDialog';
import { PropertySettingsPanel } from './PropertySettingsPanel';
import { PropertyTag } from './PropertyTag';
import { PtrPrint } from './PtrPrint';
import { RisPrint } from './RisPrint';
import { ReturnDialog } from './ReturnDialog';
import { StickerPrint } from './StickerPrint';
import { TransferDialog } from './TransferDialog';
import { WmrPrint } from './WmrPrint';
import { auditProperty, auditPropertyBatch } from './propertyAudit';
import { hasTransfer, ptrGroupProblem, type PropertyPrintJob } from './propertyFormat';
import { usePropertyData } from './usePropertyData';
import { FILTER_LABELS, usePropertyList } from './usePropertyList';

type Tab = 'items' | 'settings';
type Step = 'details' | 'edit' | 'return' | 'transfer' | 'dispose';

/** Fixed lists keep every option available even before any item uses it. */
const FIXED_OPTIONS: Partial<Record<keyof PropertyFilters, readonly string[]>> = {
  source: PROPERTY_SOURCES, condition: PROPERTY_CONDITIONS, status: PROPERTY_STATUSES,
};

/**
 * The semi-expendable property register: list, filters, import/export, return workflow and printouts.
 * Teachers get a view-only list of the items linked to their account.
 */
export function PropertyCustodianPage() {
  const auth = useAuth();
  const profile = auth.status === 'signedIn' ? auth.profile : null;
  const isAdmin = profile?.role === 'school_admin' || profile?.role === 'developer';
  const data = usePropertyData(profile ? { uid: profile.uid, isAdmin } : null);
  const list = usePropertyList(data.items);
  const [params, setParams] = useSearchParams();
  const tab: Tab = isAdmin && params.get('tab') === 'settings' ? 'settings' : 'items';

  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Dialogs hold an id, so they always show the live copy of the item.
  const [openSteps, setOpenSteps] = useState<Partial<Record<Step, string>>>({});
  const [printJob, setPrintJob] = useState<PropertyPrintJob | null>(null);

  if (!profile) return null;
  const actor = { uid: profile.uid, displayName: profile.displayName };
  const itemOf = (step: Step) => data.items.find((item) => item.id === openSteps[step]) ?? null;
  const open = (step: Step, item: PropertyItem) => setOpenSteps((current) => ({ ...current, [step]: item.id }));
  const close = (step: Step) => setOpenSteps((current) => ({ ...current, [step]: undefined }));

  function say(message: string) { setNotice(message); setActionError(''); }
  function setTab(value: Tab) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === 'items') next.delete('tab'); else next.set('tab', value);
      return next;
    }, { replace: true });
  }

  function openForm(item: PropertyItem | null) {
    if (item) open('edit', item); else close('edit');
    setFormOpen(true);
  }

  async function remove(item: PropertyItem) {
    if (!window.confirm(`Remove ${item.propertyNo} (${item.article}) from the register? Its history is removed too. This cannot be undone.`)) return;
    try {
      await deletePropertyItems([item.id]);
      auditProperty('PROPERTY_DELETE', item.id, item, item);
      close('details');
      say(`${item.propertyNo} removed.`);
    } catch (err) { setActionError(errorText(err, 'Could not remove the item.')); }
  }

  async function removeSelected() {
    const targets = list.selectedItems;
    if (!targets.length) return;
    if (!window.confirm(`Remove ${targets.length} selected item${targets.length === 1 ? '' : 's'} from the register? This cannot be undone.`)) return;
    try {
      await deletePropertyItems(targets.map((item) => item.id));
      auditPropertyBatch('PROPERTY_DELETE', targets.length);
      list.clearSelection();
      say(`${targets.length} item${targets.length === 1 ? '' : 's'} removed.`);
    } catch (err) { setActionError(errorText(err, 'Could not remove the selected items. Some may already be removed.')); }
  }

  async function exportList() {
    setExporting(true); setActionError('');
    try {
      await exportPropertyRegister(list.filtered, data.settings, list.scope, `property-register-${today()}.xlsx`);
      say(`Exported ${list.filtered.length} item${list.filtered.length === 1 ? '' : 's'} (${list.scope}).`);
    } catch (err) {
      setActionError(errorText(err, 'Could not create the Excel file.'));
    } finally {
      setExporting(false);
    }
  }

  const optionsFor = (key: keyof PropertyFilters) => FIXED_OPTIONS[key] ?? list.options[key];
  const optionLabel = (key: keyof PropertyFilters, value: string) =>
    key === 'status' ? propertyStatusLabel[value as keyof typeof propertyStatusLabel] : value;
  const selectedCount = list.selectedItems.length;
  const disposedSelected = list.selectedItems.filter((item) => item.status === 'disposed');
  const transferredSelected = list.selectedItems.filter(hasTransfer);
  const ptrProblem = ptrGroupProblem(list.selectedItems);

  const itemsPanel = (
    <section className="panel" {...(isAdmin ? { role: 'tabpanel', id: 'panel-items', 'aria-labelledby': 'tab-items' } : { 'aria-label': 'My property' })}>
      <div className="leave-toolbar property-toolbar">
        <label className="input-icon hr-search property-search">
          <Icon name="search" size={17} />
          <span className="sr-only">Search items</span>
          <input
            type="search"
            value={list.search}
            onChange={(event) => list.setSearch(event.target.value)}
            placeholder='Search, e.g. printer officer:corotan "wall fan"'
            aria-describedby="property-search-hint"
          />
        </label>
        <button
          className="button button-small button-outline"
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="property-filters"
          onClick={() => setFiltersOpen((value) => !value)}
        >
          <Icon name="filter" size={16} /> Filters{list.activeFilters.length ? ` (${list.activeFilters.length})` : ''}
        </button>
        {(list.activeFilters.length > 0 || list.search) && (
          <button className="button button-small button-outline" type="button" onClick={list.clearFilters}>Clear</button>
        )}
      </div>
      <p id="property-search-hint" className="field-hint">
        All words must match. Narrow a word with {SEARCH_FIELDS.map((field) => `${field}:`).join(' ')}; put a minus in front to exclude.
      </p>

      {filtersOpen && (
        <div className="property-filters" id="property-filters">
          {(Object.keys(FILTER_LABELS) as (keyof PropertyFilters)[]).map((key) => (
            <label className="field" key={key}>
              <span>{FILTER_LABELS[key]}</span>
              <select value={list.filters[key]} onChange={(event) => list.setFilter(key, event.target.value)}>
                <option value="">All</option>
                {optionsFor(key).map((value) => <option key={value} value={value}>{optionLabel(key, value)}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}

      {isAdmin && selectedCount > 0 && (
        <div className="property-bulk" role="region" aria-label="Selected items">
          <strong>{selectedCount} selected</strong>
          <button className="button button-small button-soft" type="button" onClick={() => setPrintJob({ kind: 'stickers', items: list.selectedItems, layout: 'sheet' })}>
            <Icon name="tag" size={16} /> Print stickers
          </button>
          {transferredSelected.length > 0 && (
            <button
              className="button button-small button-soft" type="button" disabled={Boolean(ptrProblem)} title={ptrProblem || undefined}
              aria-describedby={ptrProblem ? 'property-ptr-problem' : undefined}
              onClick={() => setPrintJob({ kind: 'ptr', items: list.selectedItems })}
            >
              <Icon name="printer" size={16} /> Transfer report (PTR, {transferredSelected.length})
            </button>
          )}
          {transferredSelected.length > 0 && ptrProblem && <small className="muted" id="property-ptr-problem">{ptrProblem}</small>}
          {disposedSelected.length > 0 && (
            <button className="button button-small button-soft" type="button" onClick={() => setPrintJob({ kind: 'wmr', items: disposedSelected })}>
              <Icon name="printer" size={16} /> Disposal report (WMR, {disposedSelected.length})
            </button>
          )}
          <button className="button button-small button-danger" type="button" onClick={() => void removeSelected()}>
            <Icon name="trash" size={16} /> Remove selected
          </button>
          <button className="button button-small button-outline" type="button" onClick={list.clearSelection}>Clear selection</button>
        </div>
      )}

      {data.loading ? (
        <p className="panel-empty"><span className="spinner spinner-small" aria-hidden="true" /> {isAdmin ? 'Loading the property register…' : 'Loading your property…'}</p>
      ) : list.filtered.length ? (
        <>
          <p className="muted property-count" role="status">
            {list.filtered.length === data.items.length ? `${data.items.length} items` : `${list.filtered.length} of ${data.items.length} items`}
          </p>
          <div className="table-scroll">
            <table className="property-table">
              <thead>
                <tr>
                  {isAdmin && (
                    <th scope="col" className="property-check">
                      <input type="checkbox" checked={list.allSelected} onChange={list.toggleAll} aria-label={`Select all ${list.filtered.length} matching items`} />
                    </th>
                  )}
                  <th scope="col">Property No.</th>
                  <th scope="col">Article</th>
                  <th scope="col">Description</th>
                  <th scope="col">Accountable</th>
                  <th scope="col">Condition</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {list.shown.map((item) => (
                  <tr key={item.id} className={list.selected.has(item.id) ? 'is-selected' : undefined}>
                    {isAdmin && (
                      <td className="property-check">
                        <input type="checkbox" checked={list.selected.has(item.id)} onChange={() => list.toggle(item.id)} aria-label={`Select ${item.propertyNo}`} />
                      </td>
                    )}
                    <td className="nowrap">
                      <strong>{item.propertyNo}</strong>
                      {item.serialNo && <small className="muted leave-cell-sub">SN {item.serialNo}</small>}
                    </td>
                    <td>{item.article}<small className="muted leave-cell-sub">{item.propertyType}</small></td>
                    <td>{item.description}</td>
                    <td>
                      {item.holder.name || <span className="muted">{item.status === 'returned' ? `From ${item.returned.holder}` : '—'}</span>}
                      {item.holder.position && <small className="muted leave-cell-sub">{item.holder.position}</small>}
                    </td>
                    <td><PropertyTag condition={item.condition} /></td>
                    <td><PropertyTag status={item.status} /></td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-button" type="button" onClick={() => open('details', item)} title="Inspect">
                          <Icon name="eye" size={17} label={`Inspect ${item.propertyNo}`} />
                        </button>
                        {isAdmin && (
                          <>
                            <button className="icon-button" type="button" onClick={() => openForm(item)} title="Edit">
                              <Icon name="edit" size={17} label={`Edit ${item.propertyNo}`} />
                            </button>
                            <button className="icon-button icon-button-danger" type="button" onClick={() => void remove(item)} title="Remove">
                              <Icon name="trash" size={17} label={`Remove ${item.propertyNo}`} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.more > 0 && (
            <button className="button button-outline leave-more" type="button" onClick={list.showMore}>Show more ({list.more} left)</button>
          )}
        </>
      ) : (
        <p className="panel-empty">
          {data.items.length
            ? 'No items match the search and filters.'
            : isAdmin
              ? 'The register is empty. Use “Add item” or import properties.xlsx.'
              : 'No property is issued to you. Items appear here once the property custodian issues them to your account.'}
        </p>
      )}
    </section>
  );

  const details = itemOf('details');
  return (
    <PageTemplate
      title={isAdmin ? 'Property Custodian' : 'My Property'}
      description={isAdmin
        ? 'Semi-expendable property: issue, return, transfer, disposal and printouts.'
        : 'Semi-expendable property issued to you, and items you returned. Ask the property custodian about any correction.'}
      actions={isAdmin ? (
        <div className="property-page-actions">
          <button className="button button-outline" type="button" onClick={() => setLinkOpen(true)} disabled={data.loading}>
            <Icon name="users" size={18} /> Link to staff accounts
          </button>
          <button className="button button-outline" type="button" onClick={() => setImportOpen(true)} disabled={data.loading}>
            <Icon name="upload" size={18} /> Import
          </button>
          <button className="button button-outline" type="button" onClick={() => void exportList()} disabled={exporting || !list.filtered.length}>
            <Icon name="download" size={18} /> {exporting ? 'Exporting…' : 'Export Excel'}
          </button>
          <button className="button" type="button" onClick={() => openForm(null)} disabled={data.loading}>
            <Icon name="plus" size={18} /> Add item
          </button>
        </div>
      ) : undefined}
    >
      <div className="documents">
        {data.error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{data.error}</span></p>}
        {actionError && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{actionError}</span></p>}
        {notice && (
          <p className="alert alert-success" role="status">
            <Icon name="check" size={18} /><span>{notice}</span>
            <button className="icon-button" type="button" onClick={() => setNotice('')}><Icon name="close" size={16} label="Dismiss" /></button>
          </p>
        )}

        {isAdmin && (
        <div className="tabs" role="tablist" aria-label="Property custodian sections">
          {([['items', 'Items', 'box'], ['settings', 'Print settings', 'settings']] as const).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              className={tab === id ? 'tab active' : 'tab'}
              onClick={() => setTab(id)}
            >
              <Icon name={icon} size={17} /> {label}
            </button>
          ))}
        </div>
        )}

        {tab === 'items' && itemsPanel}
        {isAdmin && tab === 'settings' && (
          <div role="tabpanel" id="panel-settings" aria-labelledby="tab-settings">
            <PropertySettingsPanel settings={data.settings} saved={data.settingsSaved} actorUid={profile.uid} onSaved={say} />
          </div>
        )}
      </div>

      <ItemDetailsDialog
        item={details}
        // One window at a time: Inspect gives way to the edit form or the chosen step. Teachers only view.
        onEdit={isAdmin ? (item) => { close('details'); openForm(item); } : undefined}
        actions={isAdmin ? {
          onReturn: (item) => { close('details'); open('return', item); },
          onTransfer: (item) => { close('details'); open('transfer', item); },
          onDispose: (item) => { close('details'); open('dispose', item); },
        } : undefined}
        onClose={() => close('details')}
      />
      {isAdmin && (
        <>
          <ItemFormDialog
            open={formOpen}
            editing={itemOf('edit')}
            items={data.items}
            people={data.people}
            accountIndex={data.accountIndex}
            actor={actor}
            onSaved={say}
            onClose={() => { setFormOpen(false); close('edit'); }}
            onReturn={(item) => open('return', item)}
            onTransfer={(item) => open('transfer', item)}
            onDispose={(item) => open('dispose', item)}
            onPrint={setPrintJob}
          />
          <ReturnDialog item={itemOf('return')} actor={actor} onSaved={say} onClose={() => close('return')} />
          <TransferDialog item={itemOf('transfer')} people={data.people} accountIndex={data.accountIndex} actor={actor} onSaved={say} onClose={() => close('transfer')} />
          <DisposeDialog item={itemOf('dispose')} actor={actor} onSaved={say} onClose={() => close('dispose')} />
          <ImportDialog open={importOpen} items={data.items} actor={actor} onSaved={say} onClose={() => setImportOpen(false)} />
          <LinkHoldersDialog open={linkOpen} items={data.items} accounts={data.accounts} actor={actor} onSaved={say} onClose={() => setLinkOpen(false)} />
        </>
      )}

      {printJob && (
        <PrintLayer
          title={printTitle(printJob)}
          orientation="portrait"
          onDone={() => setPrintJob(null)}
        >
          {printJob.kind === 'ris' && <RisPrint item={printJob.item} settings={data.settings} />}
          {printJob.kind === 'ics' && <IcsPrint item={printJob.item} settings={data.settings} />}
          {printJob.kind === 'stickers' && <StickerPrint items={printJob.items} layout={printJob.layout} settings={data.settings} />}
          {printJob.kind === 'wmr' && <WmrPrint items={printJob.items} settings={data.settings} />}
          {printJob.kind === 'ptr' && <PtrPrint items={printJob.items} settings={data.settings} />}
        </PrintLayer>
      )}
    </PageTemplate>
  );
}

function printTitle(job: PropertyPrintJob): string {
  switch (job.kind) {
    case 'ris': return `RIS - ${job.item.propertyNo}`;
    case 'ics': return `ICS - ${job.item.propertyNo}`;
    case 'stickers': return job.items.length === 1 ? `Sticker - ${job.items[0]!.propertyNo}` : `Stickers - ${job.items.length} items`;
    case 'wmr': return `WMR - ${today()}`;
    case 'ptr': return `PTR - ${job.items[0]!.transfer.ptrNo || job.items[0]!.propertyNo}`;
  }
}
