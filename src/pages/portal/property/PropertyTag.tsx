import { propertyStatusLabel, type PropertyCondition, type PropertyStatus } from '../../../features/property/types';
import { CONDITION_CLASS, STATUS_CLASS } from './propertyFormat';

interface PropertyTagProps {
  status?: PropertyStatus;
  condition?: PropertyCondition;
}

/** A colored tag for an item's status or condition. */
export function PropertyTag({ status, condition }: PropertyTagProps) {
  if (status) return <span className={STATUS_CLASS[status]}>{propertyStatusLabel[status]}</span>;
  if (condition) return <span className={CONDITION_CLASS[condition]}>{condition}</span>;
  return null;
}
