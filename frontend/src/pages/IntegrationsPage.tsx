import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink, FileSpreadsheet, Monitor, Save } from 'lucide-react';
import { ReceptionScanSettingsCard } from '../components/ReceptionScanSettingsCard';
import { API_BASE_URL, apiFetch } from '../services/apiClient';

export default function IntegrationsPage() {
  const [waSheetId, setWaSheetId] = useState('');
  const [waTab, setWaTab] = useState('WhatsApp Leads');
  const [resHotelCode, setResHotelCode] = useState('');
  const [resUsername, setResUsername] = useState('');
  const [saved, setSaved] = useState('');

  useQuery({
    queryKey: ['wa-config-int'],
    queryFn: async () => {
      const res = await apiFetch<{ config: { spreadsheetId: string; sheetName: string } }>(
        '/api/channels/whatsapp/config',
      );
      setWaSheetId(res.config.spreadsheetId || '');
      setWaTab(res.config.sheetName || 'WhatsApp Leads');
      return res;
    },
  });

  useQuery({
    queryKey: ['res-config-int'],
    queryFn: async () => {
      const res = await apiFetch<{ config: { hotelCode: string; username: string } }>(
        '/api/channels/resavenue/logs',
      );
      setResHotelCode(res.config.hotelCode || '');
      setResUsername(res.config.username || '');
      return res;
    },
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/channels/whatsapp/config', {
      method: 'PUT',
      body: JSON.stringify({ spreadsheetId: waSheetId, sheetName: waTab }),
    });
    await apiFetch('/api/channels/resavenue/config', {
      method: 'PUT',
      body: JSON.stringify({ enabled: true, hotelCode: resHotelCode, username: resUsername }),
    });
    setSaved('Integration settings saved!');
    window.setTimeout(() => setSaved(''), 2500);
  };

  const liveOrigin = API_BASE_URL || window.location.origin;

  return (
    <div className="w-full space-y-4 bg-[#f7f3ec] -m-1 p-3 rounded-2xl border border-[#d4c0a5] text-[#302720]">
      <div className="bg-[#49352a] text-[#f7f3ec] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-base font-bold flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-[#e8dcc8]" />
          HotMag Settings, Google Sheets, ResAvenue &amp; Reception Scan
        </h1>
      </div>

      {saved && (
        <div className="p-2.5 rounded-xl bg-[#47785b]/15 border border-[#47785b] text-xs text-[#2f563f] font-bold">
          {saved}
        </div>
      )}

      <ReceptionScanSettingsCard />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSave}
          className="bg-white rounded-xl border border-[#d4c0a5] p-4 space-y-3 text-xs"
        >
          <div className="font-extrabold uppercase tracking-wider text-[#49352a]">
            Google Sheets &amp; ResAvenue Credentials
          </div>
          <div>
            <label className="block font-bold mb-1">WhatsApp Leads Spreadsheet ID / URL</label>
            <input
              value={waSheetId}
              onChange={(e) => setWaSheetId(e.target.value)}
              placeholder="Paste Google Sheet ID..."
              className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Sheet Tab Name</label>
            <input
              value={waTab}
              onChange={(e) => setWaTab(e.target.value)}
              className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold mb-1">ResAvenue Hotel Code</label>
              <input
                value={resHotelCode}
                onChange={(e) => setResHotelCode(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">ResAvenue Username</label>
              <input
                value={resUsername}
                onChange={(e) => setResUsername(e.target.value)}
                className="w-full px-2.5 py-2 border border-[#d4c0a5] bg-[#f7f3ec] rounded-lg"
              />
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#49352a] hover:bg-[#34251e] text-[#f7f3ec] font-bold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Settings
          </button>
        </form>

        <div className="bg-white rounded-xl border border-[#d4c0a5] p-4 space-y-3 text-xs">
          <div className="font-extrabold uppercase tracking-wider text-[#49352a] flex items-center gap-1.5">
            <Monitor className="w-4 h-4 text-[#49352a]" />
            HotMag Windows Reception App (Live Print &amp; Voice)
          </div>
          <p className="text-[#958273]">
            Desktop source is now merged inside this project at{' '}
            <code className="font-mono text-[#302720]">D:\Hospitality hotel software\desktop-reception-agent</code>.
            Link it in Setup using the <strong>Business ID</strong> shown above (same ID as phone scanner).
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href="https://github.com/abhishek-singh-sahil/Motel-divine/releases/latest/download/HotMag-Reception.exe"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#49352a] hover:bg-[#34251e] text-[#f7f3ec] font-bold shadow-xs"
            >
              <Download className="w-4 h-4" /> Download Windows App (.exe)
            </a>
            <a
              href="https://github.com/abhishek-singh-sahil/Motel-divine/releases/latest"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] border border-[#958273]/50 font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Releases &amp; Updates
            </a>
          </div>
          <div className="space-y-1.5 bg-[#f7f3ec] p-3 rounded-lg border border-[#d4c0a5] font-mono text-[11px] break-all">
            <div><strong>BASE_URL:</strong> {liveOrigin}</div>
            <div><strong>ROOM_QUERIES_API:</strong> {liveOrigin}/api/channels/room-queries</div>
            <div><strong>WHATSAPP_LEADS_API:</strong> {liveOrigin}/api/channels/whatsapp/leads</div>
            <div><strong>WHATSAPP_WEBHOOK:</strong> {liveOrigin}/api/channels/webhooks/whatsapp</div>
            <div><strong>DOTPE_WEBHOOK:</strong> {liveOrigin}/api/channels/webhooks/dotpe</div>
            <div><strong>RESAVENUE_WEBHOOK:</strong> {liveOrigin}/api/channels/webhooks/resavenue</div>
            <div><strong>RESAVENUE_LEGACY:</strong> {liveOrigin}/webapi/bookings-update</div>
            <div><strong>AUTH:</strong> Business ID (x-business-id) or Desktop Key</div>
          </div>
        </div>
      </div>
    </div>
  );
}
