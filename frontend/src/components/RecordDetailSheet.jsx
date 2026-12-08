import { useRef, useState } from 'react';
import CellInput from './CellInput';
import { Sheet, Button, ListGroup, Row } from '../ui/primitives';
import Icon from '../ui/Icon';
import { recordTitle } from './RecordListRow';
import { getDueStatus } from '../dueWarningSettings';
import { toast } from '../ui/toast';

const AGENT_FIELD_IDS = ['agentName', 'agentCompany', 'agentPhone'];
const STATUS_IDS = ['paid', 'dueDate', 'reminder'];

export default function RecordDetailSheet({
  row: liveRow, open, onClose, columns, lang, t, disabled,
  onCellChange, onDelete, onAddCustomField, onCustomFieldChange, onDeleteCustomField,
  dueWarningSettings, notificationsEnabled, onEnableNotifications,
}) {
  // Keep showing the last record while the sheet animates closed.
  const lastRow = useRef(liveRow);
  const [showEmpty, setShowEmpty] = useState(false);
  const lastId = useRef(null);
  if (liveRow) lastRow.current = liveRow;
  const row = liveRow || lastRow.current;
  if (!row) return null;
  if (lastId.current !== row.id) { lastId.current = row.id; if (showEmpty) setShowEmpty(false); }

  const label = (col) => col.name[lang] || col.name.en || col.name.zh;
  const isPaid = row.paid === true || row.paid === 'true';
  const status = isPaid ? '' : getDueStatus(row.dueDate, dueWarningSettings);
  const placeholder = lang === 'zh' ? '未填写' : 'Add';

  const statusColumns = STATUS_IDS.map((id) => columns.find((col) => col.id === id)).filter(Boolean);
  const agentColumns = columns.filter((col) => AGENT_FIELD_IDS.includes(col.id));
  const otherColumns = columns.filter((col) => !AGENT_FIELD_IDS.includes(col.id) && !STATUS_IDS.includes(col.id));
  const nameIndex = otherColumns.findIndex((col) => col.id === 'name');
  const detailColumns = nameIndex >= 0
    ? [...otherColumns.slice(0, nameIndex + 1), ...agentColumns, ...otherColumns.slice(nameIndex + 1)]
    : [...otherColumns, ...agentColumns];

  const isFilled = (col) => {
    const value = row[col.id];
    if (col.type === 'checkbox') return value === true || value === 'true';
    return value !== '' && value != null && !(typeof value === 'string' && !value.trim());
  };
  const filledDetails = detailColumns.filter(isFilled);
  const revealAll = showEmpty || row._isNew || filledDetails.length === 0;
  const visibleDetails = revealAll ? detailColumns : filledDetails;
  const hiddenCount = row._isNew || filledDetails.length === 0 ? 0 : detailColumns.length - filledDetails.length;

  const input = (col) => (
    <CellInput
      type={col.type}
      value={row[col.id] || ''}
      onChange={(val) => onCellChange(row.id, col.id, val)}
      lang={lang}
      t={t}
      placeholder={placeholder}
      dueWarningSettings={dueWarningSettings}
      isPaid={isPaid}
    />
  );

  const field = (col) => col.type === 'checkbox' ? (
    <div key={col.id} className="row field-row is-inline" role="group" aria-label={label(col)}>
      <span className="row-text"><span className="row-title">{label(col)}</span></span>
      {input(col)}
    </div>
  ) : (
    <div key={col.id} className={`row field-row is-stacked field-${col.type}`} role="group" aria-label={label(col)}>
      <span className="field-label">{label(col)}</span>
      {input(col)}
    </div>
  );

  async function share() {
    const lines = [recordTitle(row, t)];
    columns.forEach((col) => {
      const value = row[col.id];
      if (value && typeof value !== 'object' && col.type !== 'checkbox' && col.type !== 'reminder') {
        lines.push(`${label(col)}: ${col.type === 'date' ? new Date(value).toLocaleString() : value}`);
      }
    });
    (row.customFields || []).forEach((f) => { if (f.value) lines.push(`${f.name || t.fieldName}: ${f.value}`); });
    try {
      await navigator.share({ title: recordTitle(row, t), text: lines.join('\n') });
    } catch (err) {
      if (err?.name !== 'AbortError') toast(err.message || 'Share failed', { tone: 'error' });
    }
  }

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const hasReminder = Boolean(row.reminder);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={recordTitle(row, t)}
      leading={canShare ? <button type="button" className="sheet-icon-btn" onClick={share} aria-label={t.share}><Icon name="share" size={21} /></button> : null}
      trailing={<Button variant="plain" className="is-bold" onClick={onClose}>{t.done}</Button>}
    >
      <fieldset className={`record-detail due-${status || (isPaid ? 'paid' : 'none')}`} disabled={disabled}>
        {statusColumns.length > 0 && (
          <ListGroup
            header={t.status}
            footer={hasReminder && !notificationsEnabled ? (
              <span className="inline-hint">
                {t.reminderNeedsNotifications}{' '}
                <button type="button" className="link-btn" onClick={onEnableNotifications}>{t.turnOn}</button>
              </span>
            ) : null}
          >
            {statusColumns.map((col) => col.type === 'reminder' || col.type === 'checkbox' ? (
              <div key={col.id} className="row field-row is-inline" role="group" aria-label={label(col)}>
                <span className="row-text"><span className="row-title">{label(col)}</span></span>
                {input(col)}
              </div>
            ) : field(col))}
          </ListGroup>
        )}

        <ListGroup header={t.details}>
          {visibleDetails.map(field)}
          {hiddenCount > 0 && (
            <Row
              title={showEmpty ? t.hideEmptyFields : t.showEmptyFields(hiddenCount)}
              className="is-accent"
              onClick={() => setShowEmpty((value) => !value)}
              aria-expanded={showEmpty}
              accessory={<Icon name="chevronDown" size={16} weight={2.4} className={`disclosure-chevron ${showEmpty ? 'is-open' : ''}`} />}
            />
          )}
        </ListGroup>

        <ListGroup header={(row.customFields || []).length ? t.extraFields : null}>
          {(row.customFields || []).map((customField, i) => (
            <div key={i} className="row field-row is-stacked custom-field">
              <div className="custom-field-header">
                <input
                  type="text"
                  className="field-label-input"
                  value={customField.name}
                  onChange={(e) => onCustomFieldChange(row.id, i, 'name', e.target.value)}
                  placeholder={t.fieldName}
                  aria-label={t.fieldName}
                />
                <button type="button" className="icon-btn-small" onClick={() => onDeleteCustomField(row.id, i)} aria-label={t.deleteBtn}>
                  <Icon name="minus" size={16} weight={2.6} />
                </button>
              </div>
              <input
                type="text"
                className="cell-input"
                value={customField.value}
                onChange={(e) => onCustomFieldChange(row.id, i, 'value', e.target.value)}
                placeholder={t.fieldValue}
                aria-label={t.fieldValue}
              />
            </div>
          ))}
          <Row icon="plus" iconColor="var(--accent)" title={t.addFieldLong} onClick={() => onAddCustomField(row.id)} className="is-accent" />
        </ListGroup>

        <ListGroup>
          <Row title={t.deleteRecord} destructive onClick={() => onDelete(row.id)} className="is-centered" />
        </ListGroup>
      </fieldset>
    </Sheet>
  );
}
