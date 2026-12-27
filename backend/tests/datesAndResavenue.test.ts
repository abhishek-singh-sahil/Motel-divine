import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { parseOtaHotelResNotifXml } from '../src/services/resavenueService.js';
import { addDaysIso, enumerateStayDates, getConsecutiveDates } from '../src/utils/dates.js';

describe('Date & Multi-Day Booking Helpers', () => {
  it('enumerates multi-day stay dates accurately without timezone drift', () => {
    expect(enumerateStayDates('2026-12-18', '2026-12-21')).toEqual([
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(enumerateStayDates('2026-12-18', '2026-12-18')).toEqual(['2026-12-18']);
    expect(addDaysIso('2026-12-30', 3)).toBe('2027-01-02');
    expect(getConsecutiveDates('2026-12-18', 4)).toEqual([
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
    ]);
  });
});

describe('ResAvenue OTA XML Parser', () => {
  it('extracts guest, channel, dates, and amount from OTA_HotelResNotifRQ', () => {
    const sampleXml = `
      <OTA_HotelResNotifRQ ResStatus="Commit">
        <HotelReservations>
          <HotelReservation>
            <UniqueID ID="RA-99881" OTA_ID="MMT-123" />
            <BookingChannel Type="OTA"><CompanyName>MAKEMYTRIP</CompanyName></BookingChannel>
            <RoomStays><RoomStay>
              <RoomTypes><RoomType><RoomDescription Name="DELUXE ROOM" /></RoomType></RoomTypes>
              <TimeSpan Start="2026-12-20" End="2026-12-22" />
              <Total TotalBookingAmount="4800" />
            </RoomStay></RoomStays>
            <ResGuests><ResGuest><Profiles><ProfileInfo><Profile><Customer>
              <PersonName><GivenName>Rahul</GivenName><Surname>Sharma</Surname></PersonName>
              <Telephone PhoneNumber="9876543210" />
              <Email>rahul@example.com</Email>
            </Customer></Profile></ProfileInfo></Profiles></ResGuest></ResGuests>
          </HotelReservation>
        </HotelReservations>
      </OTA_HotelResNotifRQ>
    `;
    const parsed = parseOtaHotelResNotifXml(sampleXml);
    expect(parsed.bookingRef).toBe('RA-99881');
    expect(parsed.channel).toBe('MAKEMYTRIP');
    expect(parsed.guestName).toBe('Rahul Sharma');
    expect(parsed.phone).toBe('9876543210');
    expect(parsed.roomType).toBe('DELUXE ROOM');
    expect(parsed.checkIn).toBe('2026-12-20');
    expect(parsed.checkOut).toBe('2026-12-22');
    expect(parsed.amount).toBe(4800);
  });
});

describe('Health Endpoint', () => {
  it('GET /api/health returns ok: true', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});
