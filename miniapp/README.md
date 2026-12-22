# Zalo mini app

Tenant and landlord client for Nhazi on Zalo. It is a separate project from the Next.js app in the repo root
(own `package.json`, React 18 + ZaUI) and uses the same backend.

```bash
cd miniapp
cp .env.example .env     # VITE_API_URL -> the backend
npm install
npm run dev              # zmp start: Zalo Mini App simulator
npm run typecheck
```

## Screens

The bottom bar has **Home**, **Search** and **Account**. Search is open to anyone; everything else needs sign-in. The
app opens on Home when signed in (renewing an expired session silently) and on Search otherwise.

- **Search**: find properties by name, address and type, or around the current location (only
  properties with a map pin, set in the web property form), as a list or on a map (first 100 matches; OpenFreeMap
  tiles); view a property and send the landlord an enquiry (sign-in needed).
- **Tenant**: invitations, items needing attention, leases, close billing period with meter readings, invoices,
  report a payment with photos, requests.
- **Landlord** (opened from Home): payments to confirm, close billing periods, meter readings, invoices (confirm / reject / record),
  requests (status and replies). Setup (properties, units, leases, services) stays on the web.
- Notifications inbox and account (name, language). No push: Zalo has no FCM; ZNS is not wired up.

## Sign-in

The mini app signs in by itself at launch, with no button and no permission prompt: `getAccessToken()` goes to
`POST /api/auth/zalo`, which reads the Zalo user id behind it and returns a 24 h session token sent as
`Authorization: Bearer …`. A new person gets an account without a phone number (`phone_number = ''`).

The phone number is optional and comes later, from a button the person presses ("Liên kết tài khoản" on the Account
screen, or on a feature that needs it: adding a property). It calls `getPhoneNumber()` and `POST /api/auth/zalo/phone`.
If an account with that number already exists (the website, or a landlord's placeholder) the Zalo login moves onto it
and the phone-less account is merged in. Without a number, invitations (addressed by phone) do not reach the person.

## Local development without Zalo

Backend, in the repo root (`.env`):

```
SESSION_JWT_SECRET=<32+ random characters>
ZALO_DEV_PHONE=+84900000001      # ignored in production
```

```bash
npm run db:migrate && npm run dev -- -p 3100
```

Here set `VITE_DEV_LOGIN=true` in `.env`.

## Going live

1. Create a Mini App at https://mini.zalo.me, then `npx zmp login` and put its `APP_ID` in `miniapp/.env`.
2. Request the `scope.userPhonenumber` and `scope.userLocation` permissions for the app.
3. Backend environment:
   - `SESSION_JWT_SECRET`, `ZALO_APP_SECRET` (the Mini App's secret key).
   - `ZALO_RELAY_URL`, `ZALO_RELAY_KEY` if the server is outside Vietnam: Zalo only answers personal-data requests from
     Vietnamese IPs. See `deploy/zalo-relay/Caddyfile`.
   - `PHOTON_URL` only to replace the public geocoder (photon.komoot.io, meant for light use) behind the web
     property form's automatic map pin.
   - `MINIAPP_ALLOWED_ORIGINS` only if Zalo's default origins are not enough.
4. Run the migrations (`npm run db:migrate`), deploy the backend, set `VITE_API_URL` in `miniapp/.env.production`.
5. In Zalo's console, allow the backend domain and the map tile domain (`tiles.openfreemap.org`), then `npm run deploy`.
