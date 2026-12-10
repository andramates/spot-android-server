# Spot Android 1–3 server

Node.js 22+: `npm ci`, `npm run dev`. Port 3001. Register with your own email/password.

- JWT authentication, users and spots stored locally in JSON. Password hashes and JWT secret remain local.
- Each account accesses its own spots (as in FoodSpot). Existing rows retain IDs; legacy rows without an owner are assigned to their previous creator, or to the first registered user if no creator is recorded. The three initial seed spots therefore belong to that first account. Existing owners are retained.
- Before a data migration, the original JSON is saved in `spots.json.backup` and a uniquely named `spots.json.backup-...`. These runtime backups are not committed.
- `GET /api/spots?page=1&limit=50` returns items, total, page and hasMore. Older clients without pagination parameters still receive an array.
- Offline Android writes use a stable, client-generated UUID and are retried without duplication.
- Photos stay on the Android device.
- Run `npm test` to validate authentication, migration, ownership, paging and retries.
