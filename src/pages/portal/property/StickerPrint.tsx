import { config } from '../../../config/config';
import type { PropertyItem, PropertySettings } from '../../../features/property/types';
import { asset } from '../../../lib/asset';
import { money, slashDate } from './propertyFormat';

interface StickerPrintProps {
  items: PropertyItem[];
  /** single: one sticker per page. sheet: as many as fit on each page. */
  layout: 'single' | 'sheet';
  settings: PropertySettings;
}

/** Property stickers, with the fields of the STICKER sheet of properties.xlsx. */
export function StickerPrint({ items, layout, settings }: StickerPrintProps) {
  return (
    <div className={layout === 'sheet' ? 'prop-stickers prop-stickers-sheet' : 'prop-stickers prop-stickers-single'}>
      {items.map((item) => {
        const rows: [string, string][] = [
          ['Property Number', item.propertyNo],
          ['Asset Classification', item.article],
          ['Item/Brand/Model', item.description],
          ['Serial Number', item.serialNo],
          ['Acquisition Cost', money(item.unitCost, true)],
          ['Acquisition Date', slashDate(item.acquiredOn || item.issuedOn)],
          ['Person Accountable', item.holder.name],
          ['Validation/Signature', ''],
        ];
        return (
          <section className="prop-sticker" key={item.id} aria-label={`Sticker for ${item.propertyNo}`}>
            <div className="prop-sticker-brand">
              <img src={asset(config.school.logo.src)} alt={config.school.logo.alt} />
              <span>{settings.entityName}</span>
            </div>
            <dl>
              {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
