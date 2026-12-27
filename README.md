# Motel Divine International — Hospitality HMS

Modern full-stack Hotel Management System built with **TypeScript, Node.js, Express, React 19, Tailwind CSS v4, and PostgreSQL (Prisma ORM)**, unifying all operational modules of `management.moteldivine.com` with the **HotMag** WhatsApp, ResAvenue OTA XML, and Room QR Assistant features.

## Key Modules Included

- **Collapsible / Closable Sidebar**: Toggle via header button or `[` key for full-screen workspace.
- **Home Room & Hall Grid**: 48 rooms across Floors 1–4 (Green = Available, Amber = Booked, Rose = Checked-In), 7 Banquet Halls × 3 shifts, live Online Food Orders, Today's Tasks, and live Clock.
- **4-Day / 7-Day / 14-Day Tape Chart**: Multi-day availability and **"Book for All Next Days"** consecutive-night booking.
- **Front Desk & Reservations**: Book Room (19 OTA/Direct sources, Meal Plans `EP`/`CP`/`MAP`/`AP`, 14 Payment Modes, Customer Search), Direct Walk-In & Pre-Booked Check-In (full KYC + Accompanying Guests), Room Shifting, Room Services, Folio, Check-Out & GST Invoice, Booking Management.
- **Banquet / Hall & Party Management**: Hall Bookings, Party Management, Party Plans.
- **Restaurant, Kitchen & Bar POS**: Table KOTs, Partner Hotels, Kitchen Menu, Zomato/Swiggy/DotPe external orders, Bar POS (5 sale modes + Store/Counter stock tracking).
- **Finance, Unpaid/Udhaar & Reports**: Standalone Invoices, Advance Money, Daily Expenses, Revenue & GST Reports, Date Wise Status printable view.
- **Channels & HotMag**: WhatsApp Direct Booking & Lead Logs (1-click Convert to Booking + QR), ResAvenue `OTA_HotelResNotifRQ` XML Webhook & Auto Room Assignment, Room QR Service Queries, Daily Offers.
- **CRM, Operations & Admin**: Customer Directory & 19 Data Well Segments, Complete Data Daily KPIs, Tasks/Complaints/Tel Directory, Room Setup, Feature Toggles & Staff User Management.

## Setup & Running Locally

1. **Start PostgreSQL** (using Docker or any local/cloud PostgreSQL 16+ instance):
   ```bash
   docker compose up -d
   ```

2. **Configure `.env`** in `backend/.env` (copy from root `.env.example`).

3. **Run Migrations & Seed Data** (seeds Admin `amitash` using `SEED_ADMIN_PASSWORD` from `.env`, all 48 rooms, 7 halls, 13 restaurant tables, party plans, room categories, and ResAvenue mappings):
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```

4. **Start Development Servers**:
   ```bash
   npm run dev:backend   # http://localhost:4000
   npm run dev:frontend  # http://localhost:5173
   ```
