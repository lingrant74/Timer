import { useEffect, useRef, useState } from 'react';
import { Sheet, Button } from '../ui/primitives';
import Icon from '../ui/Icon';
import { confirmAction } from '../ui/glass';

const COLUMN_TYPES = ['text', 'url', 'image', 'video', 'file', 'textarea', 'tel', 'number', 'date', 'dropdown', 'checkbox', 'reminder'];

function typeLabel(type, lang) {
  const labels = {
    text: { en: 'Text', zh: '文本' },
    url: { en: 'URL / Link', zh: '网址 / 链接' },
    image: { en: 'Image', zh: '图片' },
    video: { en: 'Video', zh: '视频' },
    file: { en: 'File', zh: '文件' },
    textarea: { en: 'Long text', zh: '长文本' },
    tel: { en: 'Phone', zh: '电话' },
    number: { en: 'Number', zh: '数字' },
    date: { en: 'Date', zh: '日期' },
    dropdown: { en: 'Dropdown', zh: '下拉' },
    checkbox: { en: 'Checkbox', zh: '复选框' },
    reminder: { en: 'Reminder', zh: '提醒' },
  };
  return labels[type]?.[lang] || type;
}

export default function ManageColumnsModal({ columns, setColumns, lang, t, onClose }) {
  const [orderedColumns, setOrderedColumns] = useState(columns);
  const [newNameEn, setNewNameEn] = useState('');
  const [newNameZh, setNewNameZh] = useState('');
  const [newType, setNewType] = useState('text');
  const [draggingId, setDraggingId] = useState(null);
  const orderedColumnsRef = useRef(columns);
  const draggingIdRef = useRef(null);
  const modalBodyRef = useRef(null);
  const pointerPositionRef = useRef({ x: 0, y: 0 });
  const autoScrollFrameRef = useRef(null);

  useEffect(() => () => {
    if (autoScrollFrameRef.current) cancelAnimationFrame(autoScrollFrameRef.current);
  }, []);

  function applyColumns(next, save = true) {
    orderedColumnsRef.current = next;
    setOrderedColumns(next);
    if (save) setColumns(next);
  }

  function handleAdd() {
    if (!newNameEn && !newNameZh) return;
    const id = 'col_' + crypto.randomUUID().slice(0, 8);
    applyColumns([
      ...orderedColumnsRef.current,
      { id, name: { en: newNameEn || newNameZh, zh: newNameZh || newNameEn }, type: newType },
    ]);
    setNewNameEn('');
    setNewNameZh('');
    setNewType('text');
  }

  async function handleDelete(id) {
    if (await confirmAction({ message: t.deleteColumnConfirm, confirmLabel: t.deleteColumn, cancelLabel: t.cancel, destructive: true })) {
      applyColumns(orderedColumnsRef.current.filter((col) => col.id !== id));
    }
  }

  function handleRename(id, langKey, value) {
    applyColumns(
      orderedColumnsRef.current.map((col) =>
        col.id === id ? { ...col, name: { ...col.name, [langKey]: value } } : col
      )
    );
  }

  function handleTypeChange(id, type) {
    applyColumns(
      orderedColumnsRef.current.map((col) => (col.id === id ? { ...col, type } : col))
    );
  }

  function handleDragStart(event, id) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingIdRef.current = id;
    pointerPositionRef.current = { x: event.clientX, y: event.clientY };
    setDraggingId(id);
    startAutoScroll();
  }

  function reorderAtPoint(clientX, clientY) {
    const activeId = draggingIdRef.current;
    if (!activeId) return;
    const targetItem = document.elementFromPoint(clientX, clientY)?.closest('.column-item');
    const targetId = targetItem?.dataset.columnId;
    if (!targetId || targetId === activeId) return;

    const next = [...orderedColumnsRef.current];
    const from = next.findIndex((column) => column.id === activeId);
    const to = next.findIndex((column) => column.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    applyColumns(next, false);
  }

  function handleDragMove(event) {
    pointerPositionRef.current = { x: event.clientX, y: event.clientY };
    reorderAtPoint(event.clientX, event.clientY);
  }

  function startAutoScroll() {
    if (autoScrollFrameRef.current) cancelAnimationFrame(autoScrollFrameRef.current);

    const scrollStep = () => {
      const body = modalBodyRef.current?.closest('.sheet-body');
      if (!body || !draggingIdRef.current) {
        autoScrollFrameRef.current = null;
        return;
      }

      const { x, y } = pointerPositionRef.current;
      const rect = body.getBoundingClientRect();
      const edgeSize = 85;
      let distance = 0;
      if (y > rect.bottom - edgeSize) {
        distance = Math.min(22, 4 + (y - (rect.bottom - edgeSize)) * 0.3);
      } else if (y < rect.top + edgeSize) {
        distance = -Math.min(22, 4 + ((rect.top + edgeSize) - y) * 0.3);
      }

      if (distance !== 0) {
        body.scrollTop += distance;
        reorderAtPoint(x, y);
      }
      autoScrollFrameRef.current = requestAnimationFrame(scrollStep);
    };

    autoScrollFrameRef.current = requestAnimationFrame(scrollStep);
  }

  function handleDragEnd(event) {
    if (!draggingIdRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    draggingIdRef.current = null;
    setDraggingId(null);
    if (autoScrollFrameRef.current) cancelAnimationFrame(autoScrollFrameRef.current);
    autoScrollFrameRef.current = null;
    setColumns(orderedColumnsRef.current);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={t.manageColumns}
      trailing={<Button variant="plain" className="is-bold" onClick={onClose}>{t.done}</Button>}
    >
      <div className="columns-editor" ref={modalBodyRef}>
        <div className="list-group">
          <div className="list-body columns-list">
            {orderedColumns.map((col) => (
              <div
                key={col.id}
                data-column-id={col.id}
                className={`row column-item ${draggingId === col.id ? 'is-dragging' : ''}`}
              >
                <button
                  type="button"
                  className="column-drag-handle"
                  aria-label={t.dragToReorder}
                  title={t.dragToReorder}
                  onPointerDown={(event) => handleDragStart(event, col.id)}
                  onPointerMove={handleDragMove}
                  onPointerUp={handleDragEnd}
                  onPointerCancel={handleDragEnd}
                ><Icon name="drag" size={18} weight={2.2} /></button>
                <div className="column-names">
                  <input
                    type="text"
                    className="col-name-input"
                    value={col.name.en}
                    onChange={(e) => handleRename(col.id, 'en', e.target.value)}
                    placeholder="English name"
                    aria-label="English name"
                  />
                  <input
                    type="text"
                    className="col-name-input is-secondary"
                    value={col.name.zh}
                    onChange={(e) => handleRename(col.id, 'zh', e.target.value)}
                    placeholder="中文名称"
                    aria-label="中文名称"
                  />
                </div>
                <select
                  className="col-type-select"
                  value={col.type}
                  onChange={(e) => handleTypeChange(col.id, e.target.value)}
                  aria-label={lang === 'zh' ? '类型' : 'Type'}
                >
                  {COLUMN_TYPES.map((ctype) => (
                    <option key={ctype} value={ctype}>{typeLabel(ctype, lang)}</option>
                  ))}
                </select>
                <button type="button" className="icon-btn-small" onClick={() => handleDelete(col.id)} aria-label={t.deleteBtn}>
                  <Icon name="minus" size={16} weight={2.6} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="list-group">
          <h3 className="list-header">{t.addColumn}</h3>
          <div className="list-body">
            <label className="row field-row is-stacked">
              <span className="field-label">English</span>
              <input type="text" className="cell-input" value={newNameEn} onChange={(e) => setNewNameEn(e.target.value)} placeholder="English name" />
            </label>
            <label className="row field-row is-stacked">
              <span className="field-label">中文</span>
              <input type="text" className="cell-input" value={newNameZh} onChange={(e) => setNewNameZh(e.target.value)} placeholder="中文名称" />
            </label>
            <label className="row field-row is-inline">
              <span className="row-text"><span className="row-title">{lang === 'zh' ? '类型' : 'Type'}</span></span>
              <select className="row-select" value={newType} onChange={(e) => setNewType(e.target.value)}>
                {COLUMN_TYPES.map((ctype) => (
                  <option key={ctype} value={ctype}>{typeLabel(ctype, lang)}</option>
                ))}
              </select>
            </label>
          </div>
          <Button className="add-column-btn" onClick={handleAdd} disabled={!newNameEn && !newNameZh}>{t.addColumn}</Button>
        </div>
      </div>
    </Sheet>
  );
}
