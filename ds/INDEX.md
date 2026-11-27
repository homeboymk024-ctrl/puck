# Каталог компонентов UI Kit v2 (Puck)

## Иконки UI (14×14 px · штрих ~1.25px Round · `UI Kit 02` `79:455`)

- `Puck v2 / Icon / Star` (`79:470`) — Избранное
- `Puck v2 / Icon / Plus` (`79:479`) — Плюс (служебный)
- `Puck v2 / Icon / Search` (`79:488`) — Поиск
- `Puck v2 / Icon / Phone` (`79:497`) — Синхронизация телефона
- `Puck v2 / Icon / Copy` (`79:506`) — Скопировать
- `Puck v2 / Icon / Expand` (`79:517`) — Во весь экран
- `Puck v2 / Icon / Trash` (`79:527`) — Удалить
- `Puck v2 / Icon / Check` (`79:536`) — Готово / ✓
- `Puck v2 / Icon / Close` (`79:545`) — Закрыть / Очистить поиск
- `Puck v2 / Icon / ChevronLeft` (`79:553`) — Назад
- `Puck v2 / Icon / ChevronRight` (`79:561`) — Вперёд
- `Puck v2 / Icon / Pipette` (`79:571`) — Пипетка цвета
- `Puck v2 / Icon / Edit` (`79:580`) — Редактировать
- `Puck v2 / Icon / File` (`79:589`) — Файл Проводника
- `Puck v2 / Icon / Link` (`79:599`) — Ссылка / URL
- `Puck v2 / Icon / Code` (`79:608`) — Код
- `Puck v2 / Icon / Image` (`79:618`) — Изображение
- `Puck v2 / Icon / Settings` (`79:627`) — Настройки
- `Puck v2 / Icon / Layers` (`79:637`) — Paste Stack
- `Puck v2 / Icon / ScanText` (`79:651`) — OCR распознавание
- `Puck v2 / Icon / Pin` (`79:660`) — Закрепить окно

## Иконки приложений-источников (14×14 px · нативные цвета Windows · `UI Kit 02`)

- `Puck v2 / AppIcon / Figma` (`92:574`) — Figma (`figmeta` / `Figma.exe`)
- `Puck v2 / AppIcon / Telegram` (`92:583`) — Telegram Desktop
- `Puck v2 / AppIcon / Cursor` (`92:589`) — Cursor IDE
- `Puck v2 / AppIcon / Explorer` (`92:594`) — Проводник Windows (`explorer.exe`)
- `Puck v2 / AppIcon / Chrome` (`92:595`) — Google Chrome (`SourceURL`)
- `Puck v2 / AppIcon / VSCode` (`92:603`) — VS Code
- `Puck v2 / AppIcon / Terminal` (`92:608`) — Терминал Windows
- `Puck v2 / AppIcon / Windows` (`92:614`) — Системный fallback ОС

## Векторные превью SVG (`44×28` · для `INSTANCE_SWAP` внутри `Card Type=SVG`)

- `Puck v2 / SVGArt / MascotEyes` (`112:1516`) — `mascot_eyes.svg`
- `Puck v2 / SVGArt / PuckMark` (`112:1526`) — `puck_logo_mark.svg`
- `Puck v2 / SVGArt / SearchLens` (`112:1535`) — `search_icon.svg`
- `Puck v2 / SVGArt / ChevronArrow` (`112:1543`) — `chevron_arrow.svg`
- `Puck v2 / SVGArt / WavePattern` (`112:1552`) — `waves_pattern.svg`

## Основные наборы компонентов (ComponentSets & Organisms)

- `Puck v2 / Mascot Eyes` (`79:726`) | `State`: `Default`, `Focus`, `GazeLeft`, `GazeRight`, `GazeDown`, `Blink`, `CopyAck` | Клон 1:1 глаз `73:1614` для шапки ноутча (`x: 400, y: 7`).
- `Puck v2 / Tab Chip` (`79:748`) | `State`: `Default`, `Hover`, `Active`, `Pressed`, `Disabled` | Свойства `Label`, `Count` | Таб фильтра категорий (`h: 32, r: 999`).
- `Puck v2 / Circle Button` (`79:764`) | `State`: `Default`, `Hover`, `Active`, `Disabled` | Свойство `Icon` (`INSTANCE_SWAP`) | Кнопки `★`, `Settings`, стрелки.
- `Puck v2 / Mini Action` (`79:779`) | `State`: `Default`, `Hover`, `Active`, `DangerHover` | Свойство `Icon` (`INSTANCE_SWAP`) | Кнопки `22×22` в правом верхнем углу карты (`★`, `🗑`).
- `Puck v2 / Search Bar` (`79:805`) | `State`: `Default`, `Hover`, `Focused`, `Filled` | Строка поиска `204×32` в шапке.
- `Puck v2 / Hero Copy Pill` (`79:821`) | `State`: `Default`, `Hover`, `Copied` | Центральная кнопка копирования `90×40` в превью.
- `Puck v2 / Hero Expand Button` (`79:838`) | `State`: `Default`, `Hover`, `Active` | Круглая кнопка `36×36` раскрытия/закрытия `Hero Peek`.
- `Puck v2 / Action Pill` (`79:851`) | `Kind`: `Primary`, `Secondary`, `Ghost`, `Danger` × `State`: `Default`, `Hover` | Компактные кнопки `h: 28` внутри `Hero Peek`.
- `Puck v2 / Card` (`80:683`) | `Type`: `Image`, `TextLong`, `TextShort`, `ColorLight`, `ColorDark`, `Code`, `File`, `Link`, `FigmaObject`, `SVG` × `State`: `Default`, `Active` | Свойство `Artwork` (`INSTANCE_SWAP` для `Type=SVG`) | Карточка сниппета `168×136`.
- `Puck v2 / Controls Row` (`115:1689`) | `Scroll`: `Start` (`115:1550`), `Middle` (`115:1596`), `End` (`115:1643`) | Верхняя панель `890×32`: `★`, лента категорий с затемнением краёв (`scrollX: 0 / -54 / -103`), поиск и `⚙`.
- `Puck v2 / Hero Peek` (`115:1838`) | `Kind`: `ImageWide` (`80:736`), `ImageSquare` (`115:1690`), `FigmaObject` (`115:1717`), `SVG` (`115:1760`), `OCR` (`115:1797`) | Основной блок предпросмотра `890×296, r: 20`.
- `Puck v2 / Drag Ghost` (`115:1839`) | Одиночный компонент `160×128` | Перетаскиваемая миниатюра с наклоном `-2°`, белой обводкой, синей аурой и курсором Windows.

## Расширенные модули (`UI Kit 04` `134:1821`)

- `Puck v2 / Switch` (`134:1831`) | `State`: `Off` (`134:1827`), `On` (`134:1829`) | Монохромный переключатель `36×20`.
- `Puck v2 / Keycap` (`134:1832`) | Одиночный компонент (`h: 24`, auto-hug) | Клавишная подсказка для настроек (`Ctrl+Shift+V`).
- `Puck v2 / Stack Badge` (`134:1838`) | `State`: `Next` (`134:1834`), `Queued` (`134:1836`) | Нумерованный кружок `22×22` очереди Paste Stack (`1..N`).
- `Puck v2 / Paste Stack Bar` (`134:1839`) | Одиночный компонент `890×38` | Панель управления очередью вставки.
- `Puck v2 / Empty State` (`134:1867`) | `Kind`: `NoSearchResults` (`134:1852`), `EmptyTab` (`134:1861`) | Заглушка `890×150` без результатов поиска / пустой вкладки.
- `Puck v2 / Hero Peek Alt` (`134:2025`) | `Kind`: `PDF` (`134:1870`), `Link` (`134:1914`), `Code` (`134:1953`), `Color` (`134:1989`) | Вторая группа `Hero Peek` `890×296, r: 20`.
- `Puck v2 / Tuck Shell` (`134:2074`) | `State`: `Idle` (`134:2028`), `Blink` (`134:2042`), `CopyAck` (`134:2056`) | Свёрнутый верхний ноутч (`150×44`, без текстовых плашек; `CopyAck` — подмигивание одним глазом).
- `Puck v2 / Color Loupe` (`134:2075`) | Одиночный компонент `144×172` | Экранная лупа `132×132` (`11×11` зум пикселей) + тег `#HEX`.
- `Puck v2 / Settings Body` (`134:2224`) | Одиночный компонент `890×436` | Панель настроек поведения, хоткеев и истории.
- `Puck v2 / Back Anchor Chip` (`149:3360`) | Одиночный компонент (`h: 32`, `← ★ Figma (18) ×`) | Неподвижный якорь выхода из открытой авто-папки Избранного.
- `Puck v2 / Select Check` (`158:3845`) | Одиночный компонент (`22×22`, белый круг + ✓ `#141416`) | Бейдж множественного выбора карточек (`Ctrl+клик`) для объединения в группу.
- `Puck v2 / Folder Stack` (`149:3420`) | `State`: `Resting` (`149:3370`), `FanPeek` (`149:3392`), свойство `Preview` (`INSTANCE_SWAP` → `FolderPreview`) | Стопка авто-папки `168×136` с капом максимум `3` задних карт, которые при наведении поворачиваются вправо веером (`+3°, +6°, +9°`).
- `Puck v2 / FolderPreview` (`154:3838`) | `Kind`: `Wireframe` (`154:3816`), `Code` (`154:3821`), `SVG` (`154:3823`), `Image` (`154:3837`), `Text` (`157:3819`) | Превью-лоток `156×56` для авто-папок Избранного (`INSTANCE_SWAP` внутри `Folder Stack`).
- `Puck v2 / Group Bar` (`158:3850`) | Одиночный компонент `890×38` | Панель создания новой группы из выбранных карточек (`ВЫБРАНО N`, инлайн-инпут названия + `Создать группу` / `Отмена`).
