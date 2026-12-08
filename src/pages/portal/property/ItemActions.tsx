import { Icon } from '../../../components/ui/Icon';
import type { PropertyItem } from '../../../features/property/types';

export interface ItemActionHandlers {
  onReturn: (item: PropertyItem) => void;
  onTransfer: (item: PropertyItem) => void;
  onDispose: (item: PropertyItem) => void;
}

/**
 * The next steps for an item in the return workflow: return an issued item, issue or
 * transfer one in stock or returned, and record the disposal of a returned one. The step
 * that matches the return purpose is the solid button. Nothing is shown for a disposed item.
 */
export function ItemActions({ item, onReturn, onTransfer, onDispose }: { item: PropertyItem } & ItemActionHandlers) {
  if (item.status === 'disposed') return null;
  const forDisposal = item.returnPurpose === 'disposal';
  return (
    <div className="property-actions" role="group" aria-label="Actions for this item">
      {item.status === 'issued' && (
        <button className="button button-small" type="button" onClick={() => onReturn(item)}><Icon name="undo" size={16} /> Return to custodian</button>
      )}
      {(item.status === 'available' || item.status === 'returned') && (
        <button className={forDisposal ? 'button button-small button-outline' : 'button button-small'} type="button" onClick={() => onTransfer(item)}>
          <Icon name="transfer" size={16} /> {item.status === 'available' ? 'Issue' : 'Transfer'}
        </button>
      )}
      {item.status === 'returned' && (
        <button className={forDisposal ? 'button button-small' : 'button button-small button-outline'} type="button" onClick={() => onDispose(item)}>
          <Icon name="trash" size={16} /> Edit for disposal
        </button>
      )}
    </div>
  );
}
