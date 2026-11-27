# Токены и стили дизайна (Puck v2 Tokens)

Коллекция переменных Figma: `Puck v2 Tokens` (`VariableCollectionId:77:455`, mode `Dark`)

## Поверхности и скрамы (Paint Styles)

- `Puck v2 / Surface / Desktop (#08090B)` — фон рабочего стола (`bg/desktop`)
- `Puck v2 / Surface / Notch Shell` — линейный градиент `#161618 (0%) -> #0E0F12 (42%) -> #0A0B0D (100%)`
- `Puck v2 / Surface / Ear Fillet (#161618)` — ушки ноутча `24×24` (`bg/ear`)
- `Puck v2 / Surface / Card Dark (#131418)` — фон неактивных карточек и `Hero Peek` (`bg/card`)
- `Puck v2 / Surface / Control Default (5%)` — `#FFFFFF @ 5%` (`bg/control`)
- `Puck v2 / Surface / Control Hover (10%)` — `#FFFFFF @ 10%` (`bg/control-hover`)
- `Puck v2 / Surface / Control Active (#FFFFFF)` — активная белая плашка (`bg/control-active`)
- `Puck v2 / Surface / Mini Circle (#121316 80%)` — фон кнопок `22×22` (`bg/mini-circle`)
- `Puck v2 / Surface / Overlay Pill` — градиент `4E525A -> 1C1E22` @ 60% для `Hero Copy Pill`
- `Puck v2 / Surface / Overlay Circle` — градиент `2C2F36 -> 14161A` @ 60% для `Hero Expand`
- `Puck v2 / Scrim / Filter Fade Right` (`S:a7cc584...`) — лента фильтров справа `#141518 @ 0 -> 1`
- `Puck v2 / Scrim / Filter Fade Left` (`S:8595ba3...`) — лента фильтров слева `#141518 @ 1 -> 0`
- `Puck v2 / Scrim / Card Bottom`, `Scrim / Hero Top`, `Scrim / Hero Bottom` — скрамы фото-карточек

## Текст и обводки

- Текст: `#FFFFFF` (`Primary`), `#E4E4E7` (`Secondary`), `#D4D4D8` (`Code`), `#A1A1AA` (`Muted / Eyebrow`), `#71717A` (`Subtle`), `#141416` (`On Active`), `#52525B` (`On Active Muted`), `#181612` (`On Light Swatch`)
- Обводки (строго ограничены):
  - `Stroke / Card Active (55%)` — `1.5px #FFFFFF @ 55%` **только на активной/наведённой карте и Drag Ghost**
  - `Stroke / Hairline Dark (6%)` — `1px top` **только верхняя граница футера `CardFooterInk` и `Taskbar`**
  - `Stroke / Focus Ring (28%)` — `1px #FFFFFF @ 28%` при активном фокусе ввода

## Эффекты и синяя аура (`#70A4FF`)

- `Effect / Notch Shell Shadow` — `r: 48, y: 20, #000000 @ 68%`
- `Effect / Overlay Shadow` — `r: 16, y: 6, #000000 @ 45%` (**только плавающие оверлеи рабочего стола: `Color Loupe`, `Lightbox`, окна; не кнопки!**)
- `Effect / Card Active Glow` — `r: 10.4, sp: -3, #70A4FF @ 40%` (**только активная карточка и Drag Ghost**)
- `Effect / Eye Pupil Glow` — `r: 10.92, #70A4FF @ 80%` (**только глаза маскота**)

## Стили текста (`Geist` и `Geist Mono` только)

- `Puck v2 / Hero / Title` — `Geist Bold · 24 / Auto`
- `Puck v2 / Hero / Eyebrow` — `Geist Bold · 11 / Auto · +6% ls`
- `Puck v2 / Hero / Meta` — `Geist Medium · 11.5 / Auto`
- `Puck v2 / Hero / Body Read` — `Geist Regular · 13.5 / 21`
- `Puck v2 / Controls / Tab Active` (`SemiBold 11.5`), `Tab Default` (`Regular 11.5`), `Tab Count` (`Medium 10`), `Search` (`Regular 12`), `Button Label` (`Medium 11.5`)
- `Puck v2 / Card / Text Body` (`12 / 17`), `Short Promo` (`Medium 14 / 20`), `Code` (`Geist Mono 10.5 / 16.5`), `Color Hex` (`Geist Mono Bold 13.5`), `Footer Source` (`Med 11`), `Footer Time` (`Reg 10.5`)

## Размеры и отступы

- Окно рабочего стола: `1440×900`, ноутч: `960×576` (Expanded Reader: `960×710`), `r-bottom: 32`, `Ear 24×24`
- Внутренние отступы shell: `[10, 35, 22, 35]`, внутренний шаг `itemSpacing: 14`, ширина контента `890px`
- Карточка: `168×136`, `r: 16`, gap `12px`, `CardsRow H: 144`, `Hero Peek`: `890×296, r: 20`
