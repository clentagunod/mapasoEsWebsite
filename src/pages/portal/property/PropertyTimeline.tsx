import type { PropertyEvent } from '../../../features/property/types';
import { EVENT_LABEL, dayText } from './propertyFormat';

interface PropertyTimelineProps {
  events: PropertyEvent[];
}

const recordedAt = (at: number) =>
  at ? new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

/** Where an item came from and where it went, newest first, with the admin who recorded each step. */
export function PropertyTimeline({ events }: PropertyTimelineProps) {
  if (!events.length) return <p className="panel-empty">No history recorded yet.</p>;
  return (
    <ol className="property-timeline">
      {[...events].reverse().map((event) => (
        <li key={event.id || `${event.type}-${event.at}`} className={`property-event property-event-${event.type}`}>
          <div className="property-event-head">
            <strong>{EVENT_LABEL[event.type]}</strong>
            {event.date && <span className="muted"> · {dayText(event.date)}</span>}
          </div>
          {(event.from || event.to) && (
            <p className="property-event-move">
              {event.from && <span>From <strong>{event.from}</strong></span>}
              {event.from && event.to && ' '}
              {event.to && <span>{event.from ? 'to' : 'To'} <strong>{event.to}</strong></span>}
            </p>
          )}
          {event.note && <p className="property-event-note">{event.note}</p>}
          <p className="property-event-by muted">Recorded by {event.byName || 'an administrator'}{event.at ? ` on ${recordedAt(event.at)}` : ''}</p>
        </li>
      ))}
    </ol>
  );
}
