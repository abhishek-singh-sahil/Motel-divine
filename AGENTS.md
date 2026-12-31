# Motel Divine International — PMS & HotMag Project Rules

These rules keep every change synchronized across the entire stack so related files are never missed.

## Architecture & Deployment
- **Repo root:** `D:\Hospitality hotel software` (`https://github.com/abhishek-singh-sahil/Motel-divine.git`, branch `main`)
- **Live URL:** `https://pms.moteldivine.in` (100% self-hosted on Oracle Cloud Always Free VPS — `ubuntu@137.23.43.227`, local PostgreSQL 16 `moteldivinedb`, local compressed WebP uploads in `/var/www/motel-divine/uploads/`, PM2 `motel-divine-api`, Nginx + Let's Encrypt HTTPS).
- **No external SaaS:** Do NOT re-introduce Cloudinary, Render, Vercel, or external Postgres.
- **Deploy rule:** After any code change, run `npm run build` for touched package(s), then run `scripts/deploy-vps.ps1 -CommitMessage "..."` to commit, push to `main`, and deploy live to the VPS. Verify `https://pms.moteldivine.in/api/health` returns `{"ok":true,...}`.
- **Desktop app auto-update:** Located in `desktop-reception-agent/`. When updating desktop code, bump `package.json` version and push tag `desktop-v<version>` to trigger `.github/workflows/desktop-release.yml` (publishes GitHub Release consumed by `electron-updater`).
- **Safety:** Never commit `.env` or secrets. Keep PostgreSQL port `5432` closed to the public. Never touch `moteldivine.in` root website DNS records.

## Core Business Rules (Never Break These)
1. **Dirty Room Rule:** Purple `DIRTY` badge is purely a housekeeping reminder. Dirty unbooked rooms remain **bookable/selectable** on Dashboard & Room Booking Status, included in `availableCount` and `Book Inhouse`, and **always reported as available to ResAvenue**.
2. **Checkout-Day Turnover Rule:** `BookingRoom.stayDate` stores `[checkIn, checkOut)`. On a guest's checkout date, the room is open for new advance bookings (and ResAvenue), while direct walk-in check-in waits until the departing guest checks out (accessible via the `👤` icon).
3. **Sequential ResAvenue Auto-Allocation:** Match category (`RoomCategory.resavenueRoomTypeCode` / code / name), prefer `ONLINE` rooms first, then `priority` asc, then natural numeric `roomNumber` asc (`102 → 103 → 203...`). Handle blank/missing/`null`/`NA` OTA phone, email, name, dates, and zero amounts gracefully.
4. **GST & Billing Rule (Unified Everywhere):**
   - **Room Rent (+ Extra Bed):** **5% GST INCLUDED** (`Base = Net / 1.05`, `CGST 2.5%`, `SGST 2.5%`).
   - **Food Bills / KOT:** **5% GST INCLUDED** (`Base = Net / 1.05`, `CGST 2.5%`, `SGST 2.5%`).
   - **Miscellaneous Bills:** **0% GST (No GST)**.
   - **Grand Total:** `Room + Food + Misc − Discounts`. Never add extra 5% on top when `gstInclusive` is true. Guarantee `subtotal + cgst + sgst === grandTotal` strictly to the exact paisa.
5. **Uploads & Slip Media:**
   - Upload validation regexes must always accept both `https://` AND relative `/uploads/...` paths.
   - Before emitting images to HotMag Reception Desktop (thermal/GDI+ slips or `/api/channels/offers/active`), convert WebP `/uploads/...` files to `data:image/png;base64,...` via `resolveUploadToPngDataUrl()` in `backend/src/services/localStorageService.ts` (Electron on Windows often fails to decode raw WebP buffers).
   - `DailyOffer` media (`hotelLogoDataUrl`, `paymentQrDataUrl`) should apply to all days (`MONDAY`–`SUNDAY` + `DEFAULT`) and fall back gracefully if a day row is empty.
6. **UI, Branding & Animations:**
   - **HotMag pages** (WhatsApp, Daily Offers, Room QR Assistant, Reception Scan) use warm **brown & beige** palette (`#34251e`, `#49352a`, `#5c3d28`, `#f7f3ec`, `#e8dcc8`, `#d4c0a5`).
   - Every interactive button and popup action should include clear tactile feedback (press/click animation, loading spinner inside modal buttons, toast/inline feedback) and **real-time updates** via Socket.IO + React Query invalidation (no manual page reloads required).
   - URLs shown in UI/QR codes must dynamically use `window.location.origin` (never hardcode `localhost`).
   - Reception Scan (`/hotmag-reception-scan`) must remain an installable Chrome PWA (`manifest-scan.webmanifest`, `sw.js`, PNG icons, `application/manifest+json` MIME type in Nginx).
   - Room QR Print: single room = `4in × 5.75in`; `Print All QRs` = 4-up A4 (`210mm × 297mm`, `2×2` edge-to-edge) with dashed horizontal & vertical scissor cut lines.
   - Kitchen Menu edit/delete is restricted to `ADMIN` role (`requireRole('ADMIN')`).
   - Direct Check-In (`mode === 'DIRECT'`) shows the editable **`Rooms to be checked in`** discounted rate table (`rateOverrides`); pre-booked check-in does not.

## Cross-File Dependency Map (Update All Related Parts Together)
| When changing... | Also check & update... |
| --- | --- |
| Room status / dirty / availability | `backend/src/routes/dashboardRoutes.ts`, `backend/src/services/resavenueService.ts`, `frontend/src/pages/HomeDashboardPage.tsx`, `frontend/src/pages/BookingStatusPage.tsx` |
| GST / billing / discounts / Udhar / invoices | `backend/src/routes/bookingRoutes.ts` (`check-out`), `backend/src/routes/financeRoutes.ts`, `frontend/src/pages/FolioPage.tsx` (summary + tentative bill + invoice + checkout modal), `frontend/src/pages/CustomersPage.tsx`, `backend/src/services/dailyFlowService.ts` |
| ResAvenue sync / categories / rates | `backend/src/services/resavenueService.ts`, `backend/src/config/env.ts`, `backend/src/routes/channelsRoutes.ts`, `backend/src/routes/adminRoutes.ts`, `backend/src/routes/bookingRoutes.ts`, `frontend/src/pages/ResAvenuePage.tsx` |
| Booking Email Details (free IMAP + PDF) | `backend/src/services/bookingEmailService.ts`, `backend/src/routes/channelsRoutes.ts`, `backend/src/server.ts`, `frontend/src/pages/ResAvenuePage.tsx` |
| OTA/Room price edit audit & Invoice immutability | `backend/prisma/schema.prisma` (`OtaPriceEditLog`, `BookingRoom.*Snap`, `Invoice.snapshot`), `backend/src/routes/bookingRoutes.ts`, `backend/src/services/dailyFlowService.ts`, `frontend/src/pages/DailyFlowPage.tsx`, `backend/src/routes/guestPortalRoutes.ts` |
| Daily offers / logo / QR / thermal slips | `frontend/src/pages/DailyOffersPage.tsx`, `backend/src/routes/channelsRoutes.ts`, `backend/src/services/localStorageService.ts`, `desktop-reception-agent/main.js` |
| HotMag Reception Scan / KYC images | `frontend/src/pages/HotmagReceptionScanPage.tsx`, `frontend/public/manifest-scan.webmanifest`, `frontend/public/sw.js`, `backend/src/routes/receptionScanRoutes.ts`, `frontend/src/pages/CheckInPage.tsx`, `frontend/src/pages/FolioPage.tsx` |
| Kitchen menu / POS / KOT | `backend/src/routes/posRoutes.ts`, `frontend/src/pages/RestaurantPage.tsx`, `frontend/src/pages/FolioPage.tsx` (query key `['meals']`) |
| WhatsApp / DotPe | `backend/src/routes/channelsRoutes.ts`, `frontend/src/pages/WhatsAppPage.tsx`, `frontend/src/pages/CheckInPage.tsx` (`From WP Log`) |
| Routes / Sidebar / PWA / Nginx | `frontend/src/App.tsx`, `frontend/src/layouts/DashboardLayout.tsx`, `frontend/index.html`, `frontend/public/sw.js`, VPS Nginx config |
