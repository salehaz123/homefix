# HomeFix — Home Maintenance & Fault Prevention

One codebase for a mobile app (Android / iOS) and a website, plus a backend server.

## Features (planned)
- **Appliances:** a card per appliance (AC, water heater, oven, fridge…) with purchase date and warranty.
- **Preventive maintenance calendar:** recurring tasks (AC filters, kettle descaling, smoke detector test).
- **Smart reminders:** time-based or usage-based.
- **Repair log:** past faults, repair costs, technician details.
- **Troubleshooting & manuals:** common fixes and PDF manuals by appliance model.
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
│   ├── mobile/          # Expo app → Android, iOS and Web
│   │   ├── App.tsx
│   │   └── src/
│   │       ├── components/
│   │       └── i18n/    # en / ar / he translations
│   └── server/          # Express API
│       ├── prisma/schema.prisma
│       └── src/index.ts
└── docker-compose.yml   # local PostgreSQL
```

## Getting started
Requirements: Node.js 20+, and Docker (or any PostgreSQL).

```bash
npm run install:all

# Database
docker compose up -d
cp apps/server/.env.example apps/server/.env
cd apps/server && npx prisma migrate dev --name init && cd ../..

# Run
npm run server   # API on http://localhost:4000/api/health
npm run web      # website in the browser
npm run mobile   # scan the QR code with Expo Go on your phone
```
