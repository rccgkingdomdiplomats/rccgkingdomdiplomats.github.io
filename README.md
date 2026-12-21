# RCCG Kingdom Diplomats Zonal HQ - Church Management Platform

Public church website plus a members' and administrators' portal, built with React, TypeScript, Vite, Tailwind, Firebase (Authentication + Firestore) and optional Cloudinary for public images. It runs on free tiers: GitHub Pages, Firebase Spark.

| You want to... | Read |
|---|---|
| Set it up for the first time | [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) |
| Run the church day to day | [docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) |
| Know what works and what does not | [docs/FEATURE_STATUS.md](docs/FEATURE_STATUS.md) |
| Understand security | [docs/SECURITY.md](docs/SECURITY.md) |
| See the database layout | [docs/DATA_MODEL.md](docs/DATA_MODEL.md) |
| Back up and recover | [docs/BACKUP_AND_RECOVERY.md](docs/BACKUP_AND_RECOVERY.md) |
| Technical handover | [docs/BUILD_HANDOVER.md](docs/BUILD_HANDOVER.md) |

## Commands

```bash
npm install
cp .env.example .env     # then fill in the Firebase values
npm run dev              # local site
npm run lint && npm run typecheck && npm test && npm run build
npm run test:rules       # security-rule tests (needs Java 21 and downloads the Firebase emulator)
npm run rules:generate   # after editing src/config/permissions.json
```

Access is decided by `src/config/permissions.json`. `firestore.rules` is generated from it, so the website and the database always agree.
