import { Layers } from 'lucide-react'

type Props = {
  count: number
  onPasteNext: () => void
  onClear: () => void
}

export function PasteStackBar({ count, onPasteNext, onClear }: Props) {
  return (
    <div className="context-bar">
      <div className="context-bar-left">
        <Layers size={14} style={{ flex: 'none', color: '#ffffff' }} />
        <span className="context-bar-title">PASTE STACK · ОЧЕРЕДЬ {count}</span>
        <span className="context-bar-hint">
          {count > 0 ? 'Следующий к вставке: #1 · Ctrl+клик по карте меняет порядок' : 'Ctrl+клик по карточкам добавит их в очередь вставки'}
        </span>
      </div>
      <div className="context-bar-actions">
        <button type="button" className="action-pill primary" disabled={count === 0} onClick={onPasteNext}>
          Вставить #1
        </button>
        <button type="button" className="action-pill secondary" onClick={onClear}>
          {count > 0 ? 'Очистить' : 'Выйти'}
        </button>
      </div>
    </div>
  )
}
