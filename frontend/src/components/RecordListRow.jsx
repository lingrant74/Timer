import { useEffect, useState } from 'react';
import Icon from '../ui/Icon';
import { SwipeRow } from '../ui/primitives';
import { haptic } from '../ui/haptics';
import { openContextMenu, useLongPress } from '../ui/glass';
import { getDueStatus } from '../dueWarningSettings';
import { dueTimestamp } from '../recordPriority';

export function recordTitle(row, t) {
  return row.name || row.address || t.untitledRecord;
}

export function countdownText(dateStr, t) {
  const due = dueTimestamp(dateStr);
  if (Number.isNaN(due)) return null;
  const diff = due - Date.now();
  if (diff <= 0) return t.overdue;
  const days = Math.floor(diff / 86400000);
  const hrs = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  if (days > 0) return t.countdownDaysHrs(days, hrs);
  if (hrs > 0) return t.countdownHrsMins(hrs, mins);
  return t.countdownMins(mins);
}

export default function RecordListRow({ row, lang, t, onOpen, onDelete, onTogglePaid, dueWarningSettings }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!row.dueDate) return undefined;
    const timer = setInterval(() => setTick((tick) => tick + 1), 60000);
    return () => clearInterval(timer);
  }, [row.dueDate]);

  const isPaid = row.paid === true || row.paid === 'true';
  const status = isPaid ? '' : getDueStatus(row.dueDate, dueWarningSettings);
  const due = dueTimestamp(row.dueDate);
  const dateLabel = Number.isNaN(due) ? t.noDueDate : new Date(due).toLocaleDateString(lang === 'zh' ? 'zh-CN' : undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const dueLabel = status ? countdownText(row.dueDate, t) : dateLabel;
  const amount = row.amount !== '' && row.amount != null && !Number.isNaN(Number.parseFloat(row.amount))
    ? `${lang === 'zh' ? '¥' : '$'}${Number.parseFloat(row.amount).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
    : null;

  const longPress = useLongPress(({ x, y }) => openContextMenu({
    x, y, label: recordTitle(row, t),
    items: [
      { label: t.openRecord, icon: 'doc', onSelect: () => onOpen(row.id) },
      onTogglePaid && { label: isPaid ? t.markUnpaid : t.markPaid, icon: isPaid ? 'xmarkCircle' : 'checkCircle', onSelect: () => onTogglePaid(row.id, !isPaid) },
      '-',
      { label: t.deleteRecord, icon: 'trash', destructive: true, onSelect: () => onDelete(row.id) },
    ],
  }));

  return (
    <SwipeRow onDelete={() => onDelete(row.id)} deleteLabel={t.swipeDelete} className={`record-swipe due-${status || (isPaid ? 'paid' : 'none')}`}>
      <div className="record-row-wrap" {...longPress}>
      {onTogglePaid ? (
        <button
          type="button"
          className="record-status-btn"
          role="checkbox"
          aria-checked={isPaid}
          aria-label={`${t.paid}: ${recordTitle(row, t)}`}
          onClick={() => { haptic(isPaid ? 'light' : 'success'); onTogglePaid(row.id, !isPaid); }}
        >
          <span className={`record-status status-${status || (isPaid ? 'paid' : 'none')}`} aria-hidden="true">
            {isPaid ? <Icon name="check" size={13} weight={3.2} /> : null}
          </span>
        </button>
      ) : (
        <span className="record-status-btn" aria-hidden="true">
          <span className={`record-status status-${status || (isPaid ? 'paid' : 'none')}`} />
        </span>
      )}
      <button type="button" className="row row-button record-row" onClick={() => onOpen(row.id)}>
        <span className="row-text">
          <span className="row-title">{recordTitle(row, t)}</span>
          <span className="row-subtitle">
            <span className={`record-due ${status ? 'is-warning' : ''}`}>{dueLabel}</span>
            <span className="visually-hidden">, {isPaid ? t.paid : t.unpaid}</span>
          </span>
        </span>
        {amount && <span className="row-detail record-amount">{amount}</span>}
        <Icon name="chevronRight" size={15} weight={2.4} className="row-chevron" />
      </button>
      </div>
    </SwipeRow>
  );
}
