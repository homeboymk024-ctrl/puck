import { useState } from 'react'
import { Layers, Smartphone } from 'lucide-react'
import type { IslandSettings } from '../global'

type Props = {
  settings: IslandSettings
  paused: boolean
  pasteMode: boolean
  phones: number
  shortcut: string
  clipCount: number
  onUpdateSettings: (patch: Partial<IslandSettings>) => void
  onTogglePause: (value: boolean) => void
  onTogglePasteMode: () => void
  onOpenPhone: () => void
  onClearHistory: () => void
}

function Switch({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={'switch' + (checked ? ' on' : '')}
      onClick={onToggle}
    >
      <span className="switch-knob" />
    </button>
  )
}

export function SettingsPanel({
  settings,
  paused,
  pasteMode,
  phones,
  shortcut,
  clipCount,
  onUpdateSettings,
  onTogglePause,
  onTogglePasteMode,
  onOpenPhone,
  onClearHistory,
}: Props) {
  const [confirmClear, setConfirmClear] = useState(false)

  return (
    <div className="settings-panel">
      <div className="settings-col">
        <span className="settings-section-label">ПОВЕДЕНИЕ И НОУТЧ</span>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Запуск вместе с Windows</strong>
            <span>Тихий старт в верхней области экрана</span>
          </div>
          <Switch
            checked={settings.launchAtLogin}
            label="Запуск вместе с Windows"
            onToggle={() => onUpdateSettings({ launchAtLogin: !settings.launchAtLogin })}
          />
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Слежение глаз за курсором</strong>
            <span>Плавный дрейф взгляда и моргание</span>
          </div>
          <Switch
            checked={settings.eyeTracking}
            label="Слежение глаз за курсором"
            onToggle={() => onUpdateSettings({ eyeTracking: !settings.eyeTracking })}
          />
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Автораскрытие Hero Peek</strong>
            <span>Показ большого превью при выборе карты</span>
          </div>
          <Switch
            checked={settings.autoPeek}
            label="Автораскрытие Hero Peek"
            onToggle={() => onUpdateSettings({ autoPeek: !settings.autoPeek })}
          />
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Перехват Figma CF_HTML</strong>
            <span>Сохранять слои и компоненты из Figma</span>
          </div>
          <Switch
            checked={settings.figmaHtml}
            label="Перехват Figma CF_HTML"
            onToggle={() => onUpdateSettings({ figmaHtml: !settings.figmaHtml })}
          />
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Вставка без форматирования</strong>
            <span>Вставлять только чистый текст (Plain Text)</span>
          </div>
          <Switch
            checked={settings.pastePlain}
            label="Вставка без форматирования"
            onToggle={() => onUpdateSettings({ pastePlain: !settings.pastePlain })}
          />
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Пауза захвата буфера</strong>
            <span>Временно не записывать Ctrl+C</span>
          </div>
          <Switch
            checked={paused}
            label="Пауза захвата буфера"
            onToggle={() => onTogglePause(!paused)}
          />
        </div>
      </div>

      <div className="settings-divider" aria-hidden />

      <div className="settings-col">
        <span className="settings-section-label">ИНСТРУМЕНТЫ, КЛАВИШИ И ИСТОРИЯ</span>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Телефон в локальной сети</strong>
            <span>{phones > 0 ? `Подключено устройств: ${phones}` : 'Отправка текста и фото через QR'}</span>
          </div>
          <button type="button" className="action-pill secondary" onClick={onOpenPhone}>
            <Smartphone size={12} />
            {phones > 0 ? 'Открыть' : 'QR-код'}
          </button>
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Paste Stack (очередь 1 → N)</strong>
            <span>Последовательная вставка карточек</span>
          </div>
          <Switch
            checked={pasteMode}
            label="Режим Paste Stack"
            onToggle={onTogglePasteMode}
          />
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Открыть / скрыть ноутч</strong>
            <span>Мгновенный вызов полки над окнами</span>
          </div>
          <span className="keycap">{shortcut || 'Ctrl+Alt+V'}</span>
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Экранная пипетка (Цвета)</strong>
            <span>Захват пикселя экрана в HEX</span>
          </div>
          <span className="keycap">Ctrl+Shift+I</span>
        </div>

        <div className="setting-row">
          <div className="setting-info">
            <strong>Лимит истории буфера</strong>
            <span>Исключения: {settings.excludedApps.join(', ')}</span>
          </div>
          <div className="seg-group">
            {([100, 250, 0] as const).map((limit) => (
              <button
                key={limit}
                type="button"
                className={'seg-btn' + (settings.historyLimit === limit ? ' on' : '')}
                onClick={() => onUpdateSettings({ historyLimit: limit })}
              >
                {limit === 0 ? '∞' : limit}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-footer">
          <span>Puck v2.4 · Локально · {clipCount} клипов</span>
          {confirmClear ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="action-pill primary"
                onClick={() => {
                  onClearHistory()
                  setConfirmClear(false)
                }}
              >
                Подтвердить
              </button>
              <button type="button" className="action-pill secondary" onClick={() => setConfirmClear(false)}>
                Отмена
              </button>
            </div>
          ) : (
            <button type="button" className="action-pill secondary" onClick={() => setConfirmClear(true)}>
              <Layers size={12} style={{ display: 'none' }} />
              Очистить историю
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
