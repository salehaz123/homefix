# HomeFix — Home Maintenance & Fault Prevention

One codebase for a mobile app (Android / iOS) and a website, plus a backend server.

## Features
- **Appliances:** a card per appliance (AC, water heater, oven, fridge…) with purchase date and warranty.
- **Preventive maintenance calendar:** recurring tasks (AC filters, kettle descaling, smoke detector test).
- **Smart reminders:** warranty ending (30 days, 7 days, last day) with a before-it-ends checklist, maintenance due or late, and a nightly safety check (fridge door, gas, water heater, front door…). In-app 🔔 on web and phone, plus phone alerts that arrive even when the app is closed.
- **Repair log:** past faults, repair costs, technician details.
- **AI home assistant:** describe a problem or send a photo; it says if you can fix it yourself (step by step) or need a technician, knows your appliances and warranties, follows strict safety rules (gas, electricity, water), and suggests buttons to report the fault, add a reminder, or open a page. Needs `ANTHROPIC_API_KEY` in `apps/server/.env`; without it the chat shows "not set up yet".
- **Troubleshooting & manuals:** 23 step-by-step guides for common faults (with when to call a technician), PDF manuals for every appliance with search by brand/model and a "find it online" button, and what fixed the same model before.
- **Extras:** data backup, maintenance history report (PDF), sharing a home with other residents.
- **Languages:** English (default), Arabic, Hebrew — with right-to-left support.

## Tech stack
| Part | Technology |
|---|---|
| App + website | React Native, Expo, TypeScript, i18next |
| Server | Node.js, Express, TypeScript |
| Database | PostgreSQL, Prisma |

## Project structure
```
homefix/
├── apps/
│   ├── mobile/                 # Expo app → Android, iOS and Web
│   │   ├── src/app/            # pages (Expo Router): login, home, appliances...
│   │   ├── src/components/     # reusable pieces (forms, badges, date picker)
│   │   ├── src/lib/            # talking to the server, helpers
│   │   ├── src/i18n/           # en / ar / he translations
│   │   └── tests/              # unit tests
│   └── server/                 # Express API
│       ├── prisma/             # database schema + migrations
│       ├── src/routes/         # auth, appliances, documents
│       └── tests/              # API tests
├── .github/workflows/ci.yml    # runs all tests on every push
└── docker-compose.yml          # optional local PostgreSQL
```

## Getting started
Requirements: Node.js 20+ and a PostgreSQL database (we use Neon).

```bash
npm run install:all

cp apps/server/.env.example apps/server/.env   # then fill in DATABASE_URL and JWT_SECRET
cd apps/server && npx prisma migrate dev && cd ../..

npm run server   # API on http://localhost:4000/api/health
npm run web      # website in the browser
npm run mobile   # scan the QR code with Expo Go on your phone
```

## Tests (QA)
```bash
cd apps/server && npm test   # API tests: auth, appliances, documents, access control
cd apps/mobile && npm test   # unit tests: warranty status, dates
```
The same tests run automatically on GitHub (Actions) for every push and pull request.
