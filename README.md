# Kouk1 Audio Player v1.1.0 (Electron)

Кроссплатформенный локальный аудиоплеер на базе Electron и Web Audio API для Windows и Linux.

## Возможности
- Постоянная библиотека треков на диске (`userData/library.json`) с автоматической проверкой наличия файлов при запуске.
- Нативные диалоги выбора аудиофайлов и рекурсивного сканирования папок (`MP3`, `WAV`, `FLAC`, `OGG`, `M4A`), плюс безопасный drag-and-drop через `webUtils.getPathForFile`.
- Редактор метаданных (`Название`, `Исполнитель`, `Альбом`, `Год`, `Жанр`, `Комментарий`, обложка трека):
  - Для всех форматов сохраняет изменения в `userData/library.json` (обложки хранятся в `userData/covers/`).
  - Для файлов `.mp3` дополнительно читает и **записывает ID3v2-теги прямо в файл** через `node-id3`.
- Постоянное сохранение настроек (`userData/settings.json`): темы, цвета, фоновое изображение, размытие/затемнение/прозрачность, 10-полосный эквалайзер, скорость винила и громкость.
- 10-полосный эквалайзер (`BiquadFilterNode`) с пресетами, режим винила (`0.50x–1.80x`, связанная скорость и тон) и визуализатор спектра/волны в реальном времени.
- Работает и при прямом открытии `src/index.html` в браузере (с автоматическим откатом на `localStorage`).

## Структура проекта
- `main.js` — главный процесс Electron, IPC-хранилище, диалоги и работа с ID3-тегами (`node-id3`).
- `preload.js` — безопасный мост (`contextIsolation: true`, `webUtils.getPathForFile`).
- `src/index.html` — интерфейс и Web Audio движок плеера.
- `build/icon.png` — иконка приложения (512×512 PNG).
- `package.json` — зависимости и конфигурация `electron-builder`.
- `.github/workflows/main.yml` — облачная сборка под Windows и Linux через GitHub Actions.

## Запуск локально
```bash
npm install
npm start
```

## Сборка Linux (`.tar.gz`)
```bash
npm install
npm run dist:linux
```
Готовый архив появится в папке `dist/`.

## Сборка Windows (`.exe`)
```bash
npm install
npm run dist:win
```
В папке `dist/` появятся установщик NSIS и портативный `.exe`.

## Автоматическая сборка обеих платформ (GitHub Actions)
1. Загрузите содержимое папки `kouk1-audio-player/` (включая `.github/workflows/main.yml`) в репозиторий GitHub.
2. Запушьте в ветку `main` или запустите вручную во вкладке **Actions** → **Build Kouk1 Audio Player** → **Run workflow**.
3. Скачайте готовые бинарники из раздела **Artifacts**.
4. При отправке тега вида `v1.1.0` (`git tag v1.1.0 && git push origin v1.1.0`) файлы автоматически прикрепятся к GitHub Release.
