import type { ReactNode } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { disposalText, transferTypeText, type PropertyItem } from '../../../features/property/types';
import { useModalDialog } from '../leave/shared';
import { ItemActions, type ItemActionHandlers } from './ItemActions';
import { PropertyTimeline } from './PropertyTimeline';
import { PropertyTag } from './PropertyTag';
import { dayText, hasTransfer, itemTitle, money } from './propertyFormat';

interface ItemDetailsDialogProps {
  /** null closes the dialog. */
  item: PropertyItem | null;
  /** Opens the edit form, which also holds the printouts. Left out for view-only (teachers). */
  onEdit?: (item: PropertyItem) => void;
  /** The return workflow steps (return, transfer, disposal). Left out for view-only (teachers). */
  actions?: ItemActionHandlers;
  onClose: () => void;
}

/** One item's fields, where it is in the return workflow, its next steps (admins) and its history. */
export function ItemDetailsDialog({ item, onEdit, actions, onClose }: ItemDetailsDialogProps) {
  const open = Boolean(item);
  const dialog = useModalDialog(open);
  const latest = item?.history[item.history.length - 1];

  const field = (label: string, value: ReactNode) => (
    <div><dt>{label}</dt><dd>{value || <span className="muted">—</span>}</dd></div>
  );

  return (
    <dialog ref={dialog} className="modal modal-wide" aria-labelledby="property-details-title" onClose={() => { if (open) onClose(); }}>
      {item && (
        <div className="property-details">
          <header className="modal-header">
            <div>
              <h2 id="property-details-title">{itemTitle(item)}</h2>
              <p className="modal-context">
                {item.propertyNo} · <PropertyTag status={item.status} /> <PropertyTag condition={item.condition} />
              </p>
            </div>
            <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
          </header>
          <div className="modal-body">
            {onEdit && latest?.type === 'transferred' && item.status === 'issued' && (
              <p className="alert alert-info"><Icon name="tag" size={18} /><span>Transferred to {item.holder.name}. Open Edit to print the Property Transfer Report (PTR), a new sticker and the ICS for the new holder.</span></p>
            )}
            {item.status === 'returned' && (
              <p className="alert alert-warning">
                <Icon name="undo" size={18} />
                <span>
                  Returned by {item.returned.holder || 'the accountable person'} on {dayText(item.returned.date)}
                  {item.returnPurpose ? ` for ${item.returnPurpose}` : ''}. {!actions ? 'It is with the property custodian.' : item.returnPurpose === 'transfer' ? 'Transfer it to its new holder.' : item.returnPurpose === 'disposal' ? 'Edit it for disposal.' : 'Transfer it or edit it for disposal.'}
                </span>
              </p>
            )}
            {actions && <ItemActions item={item} {...actions} />}

            <dl className="property-fields">
              {field('Property No.', item.propertyNo)}
              {field('ICS/RRSP No.', item.icsNo)}
              {field('Serial number', item.serialNo)}
              {field('Article', item.article)}
              {field('Type of property', item.propertyType)}
              {field('Item description', item.description)}
              {field('Date acquired', item.acquiredOn && dayText(item.acquiredOn))}
              {field('Estimated useful life', item.usefulLife)}
              {field('Transferred/Donated', item.source)}
              {field('Quantity', `${item.quantity} ${item.unit.toLowerCase()}${item.disposedQuantity ? ` · ${item.disposedQuantity} disposed` : ''}`)}
              {field('Amount (unit cost)', item.unitCost ? money(item.unitCost) : '')}
              {field('Total cost', item.unitCost ? money(item.unitCost * item.quantity) : '')}
              {field('Accountable person', item.holder.name && `${item.holder.name}${item.holder.position ? ` · ${item.holder.position}` : ''}`)}
              {field('Date issued', item.issuedOn && dayText(item.issuedOn))}
              {item.returned.holder && field('Returned', `${item.returned.holder} · ${dayText(item.returned.date)}${item.returned.reason ? ` · ${item.returned.reason}` : ''}`)}
              {hasTransfer(item) && field('Last transfer', [
                dayText(item.transfer.date), `${item.transfer.from.name || '—'} to ${item.transfer.to.name || '—'}`,
                transferTypeText(item.transfer), item.transfer.ptrNo && `PTR ${item.transfer.ptrNo}`, item.transfer.reason,
              ].filter(Boolean).join(' · '))}
              {item.status === 'disposed' && field('Disposal', [dayText(item.disposal.date), disposalText(item.disposal) || '—', item.disposal.orNo && `OR ${item.disposal.orNo}`, item.disposal.amount ? money(item.disposal.amount) : '', item.disposal.appraisedValue ? `appraised ${money(item.disposal.appraisedValue)}` : ''].filter(Boolean).join(' · '))}
              {field('Documents', [item.documents.ris && `RIS ${item.documents.ris}`, item.documents.ics && `ICS ${item.documents.ics}`, item.documents.par && `PAR ${item.documents.par}`].filter(Boolean).join(' · '))}
              {field('Remarks', item.remarks)}
            </dl>

            <section aria-labelledby="property-history-title">
              <h3 id="property-history-title" className="property-section-title"><Icon name="clock" size={18} /> History</h3>
              <PropertyTimeline events={item.history} />
            </section>
          </div>
          <footer className="modal-footer">
            <button className="button button-outline" type="button" onClick={onClose}>Close</button>
            {onEdit && <button className="button" type="button" onClick={() => onEdit(item)}><Icon name="edit" size={16} /> Edit</button>}
          </footer>
        </div>
      )}
    </dialog>
  );
}
