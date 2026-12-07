import type { ReactNode } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { disposalText, transferTypeText, type PropertyItem } from '../../../features/property/types';
import { useModalDialog } from '../leave/shared';
import { PropertyTimeline } from './PropertyTimeline';
import { PropertyTag } from './PropertyTag';
import { dayText, hasTransfer, itemTitle, money, type PropertyPrintJob } from './propertyFormat';

interface ItemDetailsDialogProps {
  /** null closes the dialog. */
  item: PropertyItem | null;
  onEdit: (item: PropertyItem) => void;
  onReturn: (item: PropertyItem) => void;
  onTransfer: (item: PropertyItem) => void;
  onDispose: (item: PropertyItem) => void;
  onPrint: (job: PropertyPrintJob) => void;
  onClose: () => void;
}

/** Everything about one item: its fields, the next step in the return workflow, printouts and history. */
export function ItemDetailsDialog({ item, onEdit, onReturn, onTransfer, onDispose, onPrint, onClose }: ItemDetailsDialogProps) {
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
            {latest?.type === 'transferred' && item.status === 'issued' && (
              <p className="alert alert-info"><Icon name="tag" size={18} /><span>Transferred to {item.holder.name}. Print the Property Transfer Report (PTR), a new sticker and the ICS for the new holder.</span></p>
            )}
            {item.status === 'returned' && (
              <p className="alert alert-warning">
                <Icon name="undo" size={18} />
                <span>
                  Returned by {item.returned.holder || 'the accountable person'} on {dayText(item.returned.date)}
                  {item.returnPurpose ? ` for ${item.returnPurpose}` : ''}. {item.returnPurpose === 'transfer' ? 'Transfer it to its new holder.' : item.returnPurpose === 'disposal' ? 'Edit it for disposal.' : 'Transfer it or edit it for disposal.'}
                </span>
              </p>
            )}

            <div className="property-actions" role="group" aria-label="Actions for this item">
              {item.status === 'issued' && (
                <button className="button button-small" type="button" onClick={() => onReturn(item)}><Icon name="undo" size={16} /> Return to custodian</button>
              )}
              {(item.status === 'available' || item.status === 'returned') && (
                <button className={item.returnPurpose === 'disposal' ? 'button button-small button-outline' : 'button button-small'} type="button" onClick={() => onTransfer(item)}>
                  <Icon name="transfer" size={16} /> {item.status === 'available' ? 'Issue' : 'Transfer'}
                </button>
              )}
              {item.status === 'returned' && (
                <button className={item.returnPurpose === 'disposal' ? 'button button-small' : 'button button-small button-outline'} type="button" onClick={() => onDispose(item)}>
                  <Icon name="trash" size={16} /> Edit for disposal
                </button>
              )}
              <button className="button button-small button-outline" type="button" onClick={() => onEdit(item)}><Icon name="edit" size={16} /> Edit</button>
            </div>

            <div className="property-actions" role="group" aria-label="Printouts">
              <button className="button button-small button-soft" type="button" onClick={() => onPrint({ kind: 'ris', item })} disabled={item.status === 'disposed'}>
                <Icon name="printer" size={16} /> RIS
              </button>
              <button className="button button-small button-soft" type="button" onClick={() => onPrint({ kind: 'ics', item })} disabled={item.status === 'disposed'}>
                <Icon name="printer" size={16} /> ICS
              </button>
              <button className="button button-small button-soft" type="button" onClick={() => onPrint({ kind: 'stickers', items: [item], layout: 'single' })} disabled={item.status === 'disposed'}>
                <Icon name="tag" size={16} /> Sticker
              </button>
              {hasTransfer(item) && (
                <button className="button button-small button-soft" type="button" onClick={() => onPrint({ kind: 'ptr', items: [item] })}>
                  <Icon name="printer" size={16} /> Transfer report (PTR)
                </button>
              )}
              {item.status === 'disposed' && (
                <button className="button button-small button-soft" type="button" onClick={() => onPrint({ kind: 'wmr', items: [item] })}>
                  <Icon name="printer" size={16} /> Disposal report (WMR)
                </button>
              )}
            </div>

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
        </div>
      )}
    </dialog>
  );
}
