import { useState, useEffect, useCallback, useRef } from 'react';
import { getRecords, createRecord, updateRecord, deleteRecord, getRecordColumns, saveRecordColumns, linkRecordsSubscription, createRecordMedia } from '../api';
import { compareRecordPriority, compareDueTime } from '../recordPriority';
import DataTable from '../components/DataTable';
import ManageColumnsModal from '../components/ManageColumnsModal';
import RecordDetailSheet from '../components/RecordDetailSheet';
import { NavBar, GlassButton, Menu, Banner, Button, EmptyState, Sheet, ListGroup, Row, Segmented, Spinner } from '../ui/primitives';
import Icon from '../ui/Icon';
import { toast } from '../ui/toast';
import { haptic } from '../ui/haptics';
import { confirmAction } from '../ui/glass';
import { needsInstall } from '../components/InstallInstructions';

const POLL_INTERVAL = 300000; // 5 minutes

const URL_COLUMN = { id: 'websiteUrl', name: { en: 'URL / Link', zh: '网址 / 链接' }, type: 'url' };

const DEFAULT_COLUMNS = [
  { id: 'paid', name: { en: 'Paid', zh: '已付款' }, type: 'checkbox' },
  { id: 'address', name: { en: 'Address', zh: '地址' }, type: 'text' },
  { id: 'idNumber', name: { en: 'ID', zh: '编号' }, type: 'text' },
  { id: 'topCustom1', name: { en: 'Top Field 1', zh: '上方自定义 1' }, type: 'text' },
  { id: 'topCustom2', name: { en: 'Top Field 2', zh: '上方自定义 2' }, type: 'text' },
  { id: 'topCustom3', name: { en: 'Top Field 3', zh: '上方自定义 3' }, type: 'text' },
  { id: 'topCustom4', name: { en: 'Top Field 4', zh: '上方自定义 4' }, type: 'text' },
  { id: 'topCustom5', name: { en: 'Top Field 5', zh: '上方自定义 5' }, type: 'text' },
  { id: 'name', name: { en: 'Name', zh: '姓名' }, type: 'text' },
  { id: 'agentName', name: { en: 'Agent Name', zh: '经纪人姓名' }, type: 'text' },
  { id: 'agentCompany', name: { en: 'Company', zh: '经纪人公司' }, type: 'text' },
  { id: 'agentPhone', name: { en: 'Phone', zh: '电话号码' }, type: 'tel' },
  { id: 'mainCustom1', name: { en: 'Custom 1', zh: '自定义 1' }, type: 'text' },
  { id: 'mainCustom2', name: { en: 'Custom 2', zh: '自定义 2' }, type: 'text' },
  { id: 'mainCustom3', name: { en: 'Custom 3', zh: '自定义 3' }, type: 'text' },
  { id: 'mainCustom4', name: { en: 'Custom 4', zh: '自定义 4' }, type: 'text' },
  { id: 'mainCustom5', name: { en: 'Custom 5', zh: '自定义 5' }, type: 'text' },
  { id: 'personInCharge', name: { en: 'Person in Charge', zh: '经办人' }, type: 'text' },
  { id: 'handlerSignature', name: { en: 'Handler Signature', zh: '经手签名' }, type: 'text' },
  { id: 'remarks', name: { en: 'Remarks', zh: '备注' }, type: 'textarea' },
  { id: 'amount', name: { en: 'Amount', zh: '金额' }, type: 'number' },
  { id: 'dueDate', name: { en: 'Due Date', zh: '到期日' }, type: 'date' },
  { id: 'reminder', name: { en: 'Reminder', zh: '提醒' }, type: 'reminder' },
  URL_COLUMN,
];

export default function RecordsPage({ t, lang, subscriptionId, notificationsEnabled, enableNotifications, pushError, dueWarningSettings, active = true, search = '' }) {
  const [openRowId, setOpenRowId] = useState(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);
  const [rows, setRows] = useState([]);
  const [sortBy, setSortBy] = useState(() => {
    const saved = localStorage.getItem('recordsSortV2') || 'priority-time';
    const previousOptions = {
      'amount-high': 'column:amount:desc',
      'amount-low': 'column:amount:asc',
      'due-earliest': 'column:dueDate:asc',
      'due-latest': 'column:dueDate:desc',
    };
    return previousOptions[saved] || saved;
  });
  const [showManage, setShowManage] = useState(false);
  const [error, setError] = useState(null);
  const [saveState, setSaveState] = useState('idle');
  const pending = useRef(false);
  const saving = useRef(false);
  const dirtyIds = useRef(new Set());
  const deletedIds = useRef(new Set());
  const columnsDirty = useRef(false);
  const version = useRef(0);

  function markDirty(id) {
    pending.current = true;
    version.current += 1;
    if (id) dirtyIds.current.add(id);
    setSaveState('dirty');
  }

  useEffect(() => {
    function warn(event) {
      if (!pending.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // Load data from backend
  const loadData = useCallback(async () => {
    if (pending.current || saving.current) return;
    const loadedVersion = version.current;
    try {
      const [cols, records] = await Promise.all([getRecordColumns(), getRecords()]);
      if (pending.current || saving.current || version.current !== loadedVersion) return;
      const loadedColumns = cols.length ? cols : DEFAULT_COLUMNS;
      if (loadedColumns.some((column) => column.type === 'url')) {
        setColumns(loadedColumns);
      } else {
        // Add a shared URL field without replacing any existing column or record value.
        let id = URL_COLUMN.id;
        while (loadedColumns.some((column) => column.id === id)) id += '_link';
        setColumns([...loadedColumns, { ...URL_COLUMN, id }]);
        columnsDirty.current = true;
      }
      setRows(records.map(recordToRow));
      setError(null);
    } catch {
      setError(t.errorBackend);
    } finally {
      setLoaded(true);
    }
  }, [t.errorBackend]);

  useEffect(() => {
    loadData();
    const id = setInterval(loadData, POLL_INTERVAL);
    return () => clearInterval(id);
  }, [loadData]);

  useEffect(() => {
    if (!subscriptionId) return;
    linkRecordsSubscription(subscriptionId)
      .then(() => {
        setRows((current) => current.map((row) => ({ ...row, _subscriptionId: subscriptionId })));
      })
      .catch(() => setError(t.errorCreate));
  }, [subscriptionId, t.errorCreate]);

  // Reload on tab focus
  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === 'visible') loadData();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [loadData]);

  // Convert API record to flat row for UI
  function recordToRow(record) {
    return {
      id: record.id,
      ...record.data,
      reminder: record.reminder || '',
      dueDate: record.dueDate || '',
      customFields: record.customFields || [],
      _subscriptionId: record.subscriptionId,
      _createdAt: Number(record.createdAt) || 0,
    };
  }

  // Convert flat row to API shape for saving
  function rowToPayload(row) {
    const { id, customFields, reminder, dueDate, _subscriptionId, _createdAt, _isNew, ...data } = row;
    return { data, customFields: customFields || [], reminder: reminder || '', dueDate: dueDate || '' };
  }

  const handleAddRow = () => {
    const id = `draft-${crypto.randomUUID()}`;
    const data = {};
    columns.forEach((col) => { data[col.id] = ''; });
    markDirty(id);
    setRows((prev) => [{ ...data, id, customFields: [], reminder: '', dueDate: '', _createdAt: Date.now(), _isNew: true }, ...prev]);
    setOpenRowId(id);
  };

  const handleCellChange = useCallback((rowId, key, value) => {
    markDirty(rowId);
    setRows((prev) => {
      const updated = prev.map((row) => {
        if (row.id !== rowId) return row;
        if (key === 'paid' && value === true) {
          return { ...row, paid: true, reminder: '' };
        }
        return { ...row, [key]: value };
      });
      return updated;
    });
  }, [columns]);

  const handleCustomFieldChange = useCallback((rowId, fieldIndex, key, value) => {
    markDirty(rowId);
    setRows((prev) => {
      const updated = prev.map((row) => {
        if (row.id !== rowId) return row;
        const customFields = [...(row.customFields || [])];
        customFields[fieldIndex] = { ...customFields[fieldIndex], [key]: value };
        return { ...row, customFields };
      });
      return updated;
    });
  }, []);

  const handleAddCustomField = useCallback((rowId) => {
    markDirty(rowId);
    setRows((prev) => {
      const updated = prev.map((row) => {
        if (row.id !== rowId) return row;
        const customFields = [...(row.customFields || []), { name: '', value: '' }];
        return { ...row, customFields };
      });
      return updated;
    });
  }, []);

  const handleDeleteCustomField = useCallback((rowId, fieldIndex) => {
    markDirty(rowId);
    setRows((prev) => {
      const updated = prev.map((row) => {
        if (row.id !== rowId) return row;
        const customFields = (row.customFields || []).filter((_, i) => i !== fieldIndex);
        return { ...row, customFields };
      });
      return updated;
    });
  }, []);

  const handleDelete = async (id) => {
    const ok = await confirmAction({ message: t.deleteConfirm, confirmLabel: t.deleteRecord || t.deleteBtn, cancelLabel: t.cancel, destructive: true });
    if (!ok) return;
    if (!rows.find((row) => row.id === id)?._isNew) deletedIds.current.add(id);
    dirtyIds.current.delete(id);
    markDirty();
    setRows((prev) => prev.filter((row) => row.id !== id));
    setOpenRowId((current) => (current === id ? null : current));
    toast(t.deletedPending, { icon: 'trash' });
  };

  const handleClearAll = async () => {
    const ok = await confirmAction({ message: t.clearConfirm, confirmLabel: t.clearAll, cancelLabel: t.cancel, destructive: true });
    if (!ok) return;
    rows.forEach((row) => { if (!row._isNew) deletedIds.current.add(row.id); });
    dirtyIds.current.clear();
    markDirty();
    setRows([]);
    toast(t.allCleared, { icon: 'trash' });
  };

  const handleColumnsChange = (newColumns) => {
    columnsDirty.current = true;
    markDirty();
    setColumns(newColumns);
  };

  const handleSaveAll = async () => {
    if (saving.current || !pending.current) return;
    saving.current = true;
    setSaveState('saving');
    try {
      // Save sequentially so successful writes can be acknowledged even if a later request fails.
      for (const row of rows) {
        if (!dirtyIds.current.has(row.id)) continue;
        const prepared = { ...row };
        for (const [key, value] of Object.entries(prepared)) {
          if (value && typeof value === 'object' && value._pendingMedia) {
            const media = await createRecordMedia({ name: value.name, mimeType: value.mimeType, data: value.data });
            prepared[key] = media;
          }
        }
        const payload = rowToPayload(prepared);
        const saved = row._isNew
          ? await createRecord({ ...payload, subscriptionId: subscriptionId || null })
          : await updateRecord(row.id, payload);
        dirtyIds.current.delete(row.id);
        setRows((current) => current.map((item) => item.id === row.id ? recordToRow(saved) : item));
      }
      for (const id of [...deletedIds.current]) {
        await deleteRecord(id);
        deletedIds.current.delete(id);
      }
      if (columnsDirty.current) {
        await saveRecordColumns(columns);
        columnsDirty.current = false;
      }
      pending.current = false;
      setError(null);
      setSaveState('saved');
      haptic('success');
      toast(t.savedToast);
    } catch {
      setSaveState('dirty');
      setError(t.errorSave || t.errorCreate);
      haptic('warning');
    } finally {
      saving.current = false;
    }
  };

  const searchLower = search.toLowerCase();
  const filteredRows = rows.filter((row) => {
    if (!searchLower) return true;
    return columns.some((col) => {
      const val = row[col.id];
      return val && String(val).toLowerCase().includes(searchLower);
    });
  });

  function compareOptional(a, b, direction = 1) {
    const aMissing = a === null || a === undefined || a === '' || Number.isNaN(a);
    const bMissing = b === null || b === undefined || b === '' || Number.isNaN(b);
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    return (a < b ? -1 : a > b ? 1 : 0) * direction;
  }

  const sortedRows = [...filteredRows].sort((a, b) => {
    const priority = compareRecordPriority(a, b, dueWarningSettings);
    if (priority) return priority;
    if (sortBy === 'priority-time') {
      return compareDueTime(a, b) || compareOptional(a._createdAt, b._createdAt, -1);
    }

    if (sortBy.startsWith('column:')) {
      const [, columnId, directionName] = sortBy.split(':');
      const column = columns.find((item) => item.id === columnId);
      const direction = directionName === 'desc' ? -1 : 1;
      let aValue = a[columnId];
      let bValue = b[columnId];
      if (column?.type === 'number') {
        aValue = Number.parseFloat(aValue);
        bValue = Number.parseFloat(bValue);
      } else if (column?.type === 'checkbox') {
        aValue = aValue === true || aValue === 'true' ? 1 : 0;
        bValue = bValue === true || bValue === 'true' ? 1 : 0;
      } else {
        aValue = aValue == null ? '' : String(aValue).toLocaleLowerCase(lang);
        bValue = bValue == null ? '' : String(bValue).toLocaleLowerCase(lang);
      }
      return compareOptional(aValue, bValue, direction);
    }
    if (sortBy === 'oldest') return compareOptional(a._createdAt, b._createdAt, 1);
    if (sortBy === 'amount-high') return compareOptional(Number.parseFloat(a.amount), Number.parseFloat(b.amount), -1);
    if (sortBy === 'amount-low') return compareOptional(Number.parseFloat(a.amount), Number.parseFloat(b.amount), 1);
    if (sortBy === 'due-latest') return compareOptional(a.dueDate, b.dueDate, -1);
    if (sortBy === 'due-earliest') return compareOptional(a.dueDate, b.dueDate, 1);
    return compareOptional(a._createdAt, b._createdAt, -1);
  });

  function handleSortChange(event) {
    const next = event.target.value;
    setSortBy(next);
    localStorage.setItem('recordsSortV2', next);
  }

  function handleColumnSort(columnId) {
    const prefix = `column:${columnId}:`;
    const next = sortBy === `${prefix}asc` ? `${prefix}desc` : `${prefix}asc`;
    setSortBy(next);
    localStorage.setItem('recordsSortV2', next);
  }

  const hasAmountColumn = columns.some((col) => col.id === 'amount');
  const totalAmount = hasAmountColumn
    ? rows.reduce((sum, row) => {
        const amount = parseFloat(row.amount);
        return sum + (Number.isNaN(amount) ? 0 : amount);
      }, 0)
    : null;

  const formattedTotal = totalAmount !== null
    ? totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : null;

  function applySort(next) {
    haptic();
    setSortBy(next);
    localStorage.setItem('recordsSortV2', next);
  }

  function turnOnNotifications() {
    if (needsInstall()) toast(t.installRowSub, { icon: 'homeAdd' });
    else enableNotifications();
  }

  const currency = lang === 'zh' ? '¥' : '$';
  const openRow = openRowId ? rows.find((row) => row.id === openRowId) : null;
  const sortColumnId = sortBy.startsWith('column:') ? sortBy.split(':')[1] : '';
  const sortDirection = sortBy.endsWith(':desc') ? 'desc' : 'asc';
  const columnLabel = (column) => column.name[lang] || column.name.en || column.name.zh;
  const subtitle = [t.recordsCount(rows.length), formattedTotal !== null ? `${currency}${formattedTotal}` : null].filter(Boolean).join(' · ');
  const isSaving = saveState === 'saving';

  return (
    <div className="page records-page">
      <NavBar
        title={t.recordsTitle}
        subtitle={loaded ? subtitle : null}
        actions={(
          <>
            <Menu
              label={t.more}
              trigger={(props) => <GlassButton icon="ellipsis" label={t.more} onClick={props.toggle} aria-haspopup="menu" aria-expanded={props.open} />}
              items={[
                { label: t.sort, icon: 'sort', onSelect: () => setSortOpen(true) },
                { label: t.manageColumns, icon: 'columns', onSelect: () => setShowManage(true) },
                !notificationsEnabled && { label: t.enableNotifications, icon: 'bell', onSelect: turnOnNotifications },
                rows.length > 0 && '-',
                rows.length > 0 && { label: t.clearAll, icon: 'trash', destructive: true, onSelect: handleClearAll },
              ]}
            />
            <GlassButton icon="plus" tint label={t.newRecord} onClick={handleAddRow} disabled={isSaving} />
          </>
        )}
      />

      {error && <Banner action={<Button variant="plain" size="small" onClick={() => { setError(null); loadData(); }}>{t.retry}</Button>}>{error}</Banner>}
      {pushError && <Banner>{pushError}</Banner>}

      {!loaded ? (
        <div className="page-loading"><Spinner label={t.loading} size={28} /></div>
      ) : rows.length === 0 && !error ? (
        <EmptyState
          icon="doc"
          title={t.noRecordsTitle}
          message={t.emptyRecordsSub}
          action={<Button onClick={handleAddRow}>{t.newRecord}</Button>}
        />
      ) : filteredRows.length === 0 && rows.length > 0 ? (
        <EmptyState icon="search" title={t.noMatchTitle} message={t.noMatch} />
      ) : (
        <fieldset className="records-editor" disabled={isSaving}>
          <DataTable
            columns={columns}
            rows={sortedRows}
            lang={lang}
            t={t}
            onCellChange={handleCellChange}
            onDelete={handleDelete}
            onOpen={setOpenRowId}
            onAddCustomField={handleAddCustomField}
            onCustomFieldChange={handleCustomFieldChange}
            onDeleteCustomField={handleDeleteCustomField}
            dueWarningSettings={dueWarningSettings}
            sortBy={sortBy}
            onSortColumn={handleColumnSort}
          />
        </fieldset>
      )}

      {active && (saveState === 'dirty' || isSaving) && (
        <div className="save-bar glass" role="status">
          <span className="save-bar-text">{t.unsavedChanges}</span>
          <Button size="small" onClick={handleSaveAll} disabled={isSaving}>
            {isSaving ? <><Spinner size={15} /> {t.saving}</> : t.save}
          </Button>
        </div>
      )}

      <RecordDetailSheet
        row={openRow}
        open={Boolean(openRow)}
        onClose={() => setOpenRowId(null)}
        columns={columns}
        lang={lang}
        t={t}
        disabled={isSaving}
        onCellChange={handleCellChange}
        onDelete={handleDelete}
        onAddCustomField={handleAddCustomField}
        onCustomFieldChange={handleCustomFieldChange}
        onDeleteCustomField={handleDeleteCustomField}
        dueWarningSettings={dueWarningSettings}
        notificationsEnabled={notificationsEnabled}
        onEnableNotifications={turnOnNotifications}
      />

      <Sheet open={sortOpen} onClose={() => setSortOpen(false)} title={t.sort} detent="auto"
        trailing={<Button variant="plain" className="is-bold" onClick={() => setSortOpen(false)}>{t.done}</Button>}>
        <ListGroup>
          {[
            { value: 'priority-time', label: t.sortPriority },
            { value: 'newest', label: t.sortNewest },
            { value: 'oldest', label: t.sortOldest },
          ].map((option) => (
            <Row key={option.value} title={option.label} onClick={() => applySort(option.value)}
              role="menuitemradio" aria-checked={sortBy === option.value}
              accessory={sortBy === option.value ? <Icon name="check" size={18} weight={2.6} className="row-check" /> : null} />
          ))}
        </ListGroup>
        <ListGroup header={t.sortByField} footer={sortColumnId ? t[sortDirection === 'asc' ? 'sortColumnAsc' : 'sortColumnDesc'](columnLabel(columns.find((c) => c.id === sortColumnId) || { name: { en: '' } }), columns.find((c) => c.id === sortColumnId)?.type) : null}>
          <label className="row">
            <span className="row-text"><span className="row-title">{t.chooseField}</span></span>
            <select
              className="row-select"
              value={sortColumnId}
              onChange={(event) => event.target.value ? applySort(`column:${event.target.value}:${sortDirection}`) : applySort('priority-time')}
            >
              <option value="">—</option>
              {columns.map((column) => <option key={column.id} value={column.id}>{columnLabel(column)}</option>)}
            </select>
          </label>
          {sortColumnId && (
            <div className="row">
              <Segmented
                label={t.sort}
                value={sortDirection}
                onChange={(direction) => applySort(`column:${sortColumnId}:${direction}`)}
                options={[{ value: 'asc', label: t.ascending }, { value: 'desc', label: t.descending }]}
              />
            </div>
          )}
        </ListGroup>
      </Sheet>

      {showManage && (
        <ManageColumnsModal
          columns={columns}
          setColumns={handleColumnsChange}
          lang={lang}
          t={t}
          onClose={() => setShowManage(false)}
        />
      )}
    </div>
  );
}
