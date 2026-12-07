import type { PropertyItem } from '../../../features/property/types';
import { recordAuditEvent, type AuditAction } from '../../../lib/auditService';

/*
 * Audit entries for the Property Custodian. Only these fields reach the audit
 * sheet; AuditLog.gs filters the same fields again on its side.
 */

type Summary = Pick<PropertyItem, 'propertyNo' | 'article' | 'condition' | 'status'> & { holder: { name: string } };

const summary = (item: Summary) => ({
  propertyNo: item.propertyNo, article: item.article, officer: item.holder.name, condition: item.condition, status: item.status,
});

/** Fire-and-forget: a logging outage never blocks property work. */
export function auditProperty(action: AuditAction, id: string, item: Summary, previous?: Summary) {
  void recordAuditEvent(action, {
    sheet: 'propertyItems', recordId: id,
    oldValue: previous ? summary(previous) : undefined,
    newValue: action === 'PROPERTY_DELETE' ? { status: 'deleted' } : summary(item),
  });
}

/** One entry for a whole import or bulk removal, with the count. */
export function auditPropertyBatch(action: 'PROPERTY_IMPORT' | 'PROPERTY_DELETE', count: number) {
  void recordAuditEvent(action, { sheet: 'propertyItems', newValue: { count, status: action === 'PROPERTY_DELETE' ? 'deleted' : 'imported' } });
}
