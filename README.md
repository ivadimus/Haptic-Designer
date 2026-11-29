# Haptic Designer

Прототип расстановки хэптиков по видео. Логика типов — [Apple HIG: Playing haptics → iOS](https://developer.apple.com/design/human-interface-guidelines/playing-haptics#iOS).

## Как устроено по Apple HIG

### Системные паттерны (UIFeedbackGenerator)

| Категория | Смысл | Примеры в видео |
|-----------|--------|------------------|
| **Notification** | Исход задачи/действия | Монета собрана → Success, ошибка → Error |
| **Impact** | «Физический» удар к сцене | Появление панели, столкновение, snap |
| **Selection** | Значение меняется | Скролл, слайдер, смена пункта меню |

- **Notification**: `success` \| `warning` \| `error`
- **Impact**: `light` \| `medium` \| `heavy` \| `soft` \| `rigid`
- **Selection**: один стандартный паттерн

### Кастом (Core Haptics), для игр

- **Transient** — короткие импульсы (импульсы и delay в редакторе)
- **Continuous** — длинная вибрация (позже)
- **Intensity** и **Sharpness** — шкалы в UI

### Best practices из HIG

- Использовать системные паттерны по назначению
- Короткие дискретные хэптики в обычных приложениях
- Согласованность с визуалом и звуком
- Не злоупотреблять; хэптики должны быть опциональными

## Запуск

**Не открывайте** корневой `index.html` двойным щелчком — экран будет пустым.

| Действие | Файл |
|----------|------|
| Разработка | **`Start Haptic Designer.bat`** |
| Собранная версия | **`Open Offline.bat`** |
| Инструкция | `КАК ЗАПУСТИТЬ.html` |

Или в терминале:

```bash
npm install
npm run dev
```

Откройте http://localhost:5173

Экспорт: `toAppleExport()` в `src/types/haptic.ts`.