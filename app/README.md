# Temporal Horizon

Timer pomodoro web con task manager integrato.

L'ho fatto per avere un workspace unico, semplice da usare ogni giorno:
- timer focus/break
- task con priorita e stima
- statistiche esportabili

## Cosa fa

- Timer pomodoro con `start / pause / resume / reset / skip`
- Ciclo `focus / break / long break` configurabile
- Task panel con:
  - creazione/modifica
  - priorita `high / medium / low`
  - stima e rimanenti
  - `Set active`, `Archive`, `Restore`, `Delete`
  - import/export JSON
  - smart sort opzionale
- Stats panel con range `day / week / month`
- Export stats in `CSV` e `JSON`
- Login con email/password + Google
- Notifiche browser opzionali
- Persistenza con Firebase Auth + Firestore

## Stack

- React 19 + TypeScript
- Vite 7
- Zustand
- Firebase Auth + Firestore
- Vitest

## Avvio rapido (locale)

Esegui tutto dentro `app/`.

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

## Variabili ambiente

Obbligatorie:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Opzionali:

- `VITE_SITE_URL`
- `VITE_APP_VERSION`
- `VITE_CONTACT_EMAIL`
- `VITE_LINKEDIN_URL`

## Script utili

- `npm run dev` - avvio locale
- `npm run build` - build produzione
- `npm run preview` - preview build
- `npm run lint` - lint
- `npm run typecheck` - controllo TypeScript
- `npm run test` - test unitari
- `npm run quality` - lint + typecheck + build

## Deploy

Build:

```bash
npm run build
```

Output in `dist/`.

## Stato

Il progetto e attivo e in evoluzione.
Lo sto migliorando in modo incrementale, feature per feature.

## Uso pubblico

Repo pubblico: puoi forkarlo, modificarlo e deployarlo dove vuoi.

## Crediti

Funkylized / Gabriele Morabito
