# Тихий день

Личный дневник на Expo, React Native и TypeScript. В первой версии есть план дня и недели, таймер фокуса, трекер привычек, вечерний итог, котик и награды.

## Запуск

```sh
npm install
npm run web
```

Для нативной разработки запусти `npm start` и открой проект на симуляторе или на телефоне с клиентом Expo, совместимым с SDK 54. Для проверки типов используй `npm run typecheck`. Статическая сборка для хостинга создаётся командой `npm run build:web`.

## Данные

Записи хранятся локально через AsyncStorage. В «Награды → Резервная копия» можно скопировать JSON, а на другом устройстве вставить его, проверить и подтвердить замену записей. Автоматической синхронизации пока нет.

Модель данных имеет версию. У задач стабильные ID и необязательный источник с внешним идентификатором. Для будущих интеграций внешний ID пригодится для повторного импорта без дублей. ChatGPT и Google Calendar потребуют отдельного API с проверкой доступа. Токены интеграций должны храниться на сервере. Календарные события можно выводить отдельно от задач, чтобы их просмотр не влиял на баллы.

## GitHub

Целевой репозиторий — `NikaOrl/digital-diary`. Для копии проекта без папки `.git` эти команды задают настройки только в новом репозитории:

```sh
git init -b main
git config --local user.name NikaOrl
git config --local user.email '29703381+NikaOrl@users.noreply.github.com'
git config --local credential.https://github.com.username NikaOrl
git config --local credential.https://github.com.useHttpPath true
git remote add origin https://NikaOrl@github.com/NikaOrl/digital-diary.git
```
