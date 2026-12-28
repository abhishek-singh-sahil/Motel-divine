import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Monitor,
  Save,
} from 'lucide-react';
import { ReceptionScanSettingsCard } from '../components/ReceptionScanSettingsCard';
import { API_BASE_URL, apiFetch } from '../services/apiClient';

export default function IntegrationsPage() {
  const queryClient = useQueryClient();

  const [waSheetId, setWaSheetId] = useState('');
  const [waTab, setWaTab] = useState('WhatsApp Leads');

  const [resHotelCode, setResHotelCode] = useState('260');
  const [resUsername, setResUsername] = useState('amitashg@hotmail.com');
  const [resPassword, setResPassword] = useState('');
  const [resAriPushUrl, setResAriPushUrl] = useState('');

  const [hotelName, setHotelName] = useState('Motel Divine International');
  const [gstin, setGstin] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savingWa, setSavingWa] = useState(false);
  const [savingRes, setSavingRes] = useState(false);
  const [savingProp, setSavingProp] = useState(false);

  const scanCfgQuery = useQuery({
    queryKey: ['reception-scan-config'],
    queryFn: () =>
      apiFetch<{ config: { businessId: string; enabled: boolean } }>('/api/reception-scan/config'),
  });

  const waCfgQuery = useQuery({
    queryKey: ['wa-config-int'],
    queryFn: () =>
      apiFetch<{ config: { spreadsheetId: string; sheetName: string } }>(
        '/api/channels/whatsapp/config',
      ),
  });

  const resCfgQuery = useQuery({
    queryKey: ['res-config-int'],
    queryFn: () =>
      apiFetch<{
        config: {
          hotelCode: string;
          username: string;
          ariPushUrl?: string;
        };
      }>('/api/channels/resavenue/logs'),
  });

  const propQuery = useQuery({
    queryKey: ['property-settings'],
    queryFn: () =>
      apiFetch<{
        settings: {
          hotelName: string;
          gstin: string;
          phone: string;
          email: string;
          address: string;
        };
      }>('/api/admin/settings'),
  });

  useEffect(() => {
    if (waCfgQuery.data?.config) {
      setWaSheetId(waCfgQuery.data.config.spreadsheetId || '');
      setWaTab(waCfgQuery.data.config.sheetName || 'WhatsApp Leads');
    }
  }, [waCfgQuery.data]);

  useEffect(() => {
    if (resCfgQuery.data?.config) {
      setResHotelCode(resCfgQuery.data.config.hotelCode || '260');
      setResUsername(resCfgQuery.data.config.username || '');
      setResAriPushUrl(resCfgQuery.data.config.ariPushUrl || '');
    }
  }, [resCfgQuery.data]);

  useEffect(() => {
    if (propQuery.data?.settings) {
      setHotelName(propQuery.data.settings.hotelName || 'Motel Divine International');
      setGstin(propQuery.data.settings.gstin || '');
      setPhone(propQuery.data.settings.phone || '');
      setEmail(propQuery.data.settings.email || '');
      setAddress(propQuery.data.settings.address || '');
    }
  }, [propQuery.data]);

  const flash = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3500);
  };

  const handleCopy = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const saveWhatsAppSheet = async () => {
    setSavingWa(true);
    try {
      await apiFetch('/api/channels/whatsapp/config', {
        method: 'PUT',
        body: JSON.stringify({ spreadsheetId: waSheetId.trim(), sheetName: waTab.trim() }),
      });
      await queryClient.invalidateQueries({ queryKey: ['wa-config-int'] });
      flash('success', 'WhatsApp Google Sheet settings saved.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingWa(false);
    }
  };

  const saveResAvenue = async () => {
    setSavingRes(true);
    try {
      await apiFetch('/api/channels/resavenue/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: true,
          hotelCode: resHotelCode.trim(),
          username: resUsername.trim(),
          ...(resPassword.trim() ? { password: resPassword.trim() } : {}),
          ariPushUrl: resAriPushUrl.trim(),
        }),
      });
      setResPassword('');
      await queryClient.invalidateQueries({ queryKey: ['res-config-int'] });
      flash('success', 'ResAvenue webhook & channel settings saved.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingRes(false);
    }
  };

  const saveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProp(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          hotelName: hotelName.trim(),
          gstin: gstin.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['property-settings'] });
      flash('success', 'Property profile updated.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingProp(false);
    }
  };

  const liveOrigin = API_BASE_URL || window.location.origin;
  const businessId = scanCfgQuery.data?.config?.businessId || 'Loading...';

  return (
    <div className="w-full space-y-6 bg-[#f7f3ec] -m-1 p-4 sm:p-5 rounded-2xl border border-[#d4c0a5] text-[#302720]">
      {/* HotMag Settings Header */}
      <div className="border-b border-[#D4C0A5] pb-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#34251E]">
          Sheets &amp; Reception Settings
        </h1>
        <p className="text-xs sm:text-sm text-[#7d6858] mt-0.5">
          Phone Live Scan, HotMag Reception Desktop App (.exe), Business ID &amp; credentials, Google Sheets, ResAvenue &amp; property profile.
        </p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-sm font-semibold ${
            notice.type === 'success'
              ? 'border-[#47785B]/40 bg-[#47785B]/10 text-[#2d573e]'
              : 'border-[#B94A48]/40 bg-[#B94A48]/10 text-[#8f2f2d]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Keep HotMag Reception Phone Scan Setup intact at top */}
      <ReceptionScanSettingsCard />

      {/* HotMag Reception Desktop App (.exe) & Credentials (matching HotMag IntegrationsPage) */}
      <div className="bg-[#FFFDF9] rounded-xl border border-[#D4C0A5] p-5 sm:p-6 space-y-5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E8DCC8] pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#34251E] text-[#E8DCC8] flex items-center justify-center shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#34251E]">
                HotMag Reception Desktop App (.exe)
              </h2>
              <p className="text-xs text-[#958273] mt-0.5">
                Install on your reception Windows PC for dual-speaker voice alerts, Room Query monitor, and silent 80mm thermal printing.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="https://github.com/abhishek-singh-sahil/Motel-divine/releases/latest/download/HotMag-Reception.exe"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#49352A] hover:bg-[#34251E] text-[#f7f3ec] text-xs font-bold shadow-xs"
            >
              <Download className="w-4 h-4" /> Download HotMag-Reception.exe
            </a>
            <a
              href="https://github.com/abhishek-singh-sahil/Motel-divine/releases/latest"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E8DCC8] hover:bg-[#D4C0A5] text-[#34251E] text-xs font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Releases
            </a>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {[
            { key: 'bizId', label: 'Business ID (Same as Phone Scan)', value: businessId },
            { key: 'backendUrl', label: 'Backend URL (Required in App)', value: liveOrigin },
            { key: 'desktopKey', label: 'Desktop Key (Optional)', value: 'hotmag_reception_2026' },
          ].map((item) => (
            <div
              key={item.key}
              className="p-3.5 rounded-xl bg-[#F7F3EC] border border-[#E8DCC8] space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#958273]">
                  {item.label}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(item.key, item.value)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#34251E] hover:text-[#47785B] cursor-pointer"
                >
                  {copiedKey === item.key ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#47785B]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
              <p className="font-mono text-xs text-[#34251E] break-all select-all">
                {item.value}
              </p>
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-xl bg-[#F7F3EC]/70 border border-[#E8DCC8] text-xs text-[#6A5243] space-y-1">
          <p className="font-bold text-[#34251E]">Quick Setup Steps:</p>
          <p>
            1. Run <code>HotMag-Reception.exe</code> (if Windows SmartScreen shows &ldquo;Windows protected your PC&rdquo;, click <strong>More info → Run anyway</strong>).
          </p>
          <p>
            2. Open the <strong>Setup</strong> tab in the app, paste your <strong>Backend URL</strong> and <strong>Business ID</strong> above, then click <strong>Save &amp; Connect</strong>.
          </p>
          <p>
            3. Assign <strong>Speaker 1 (Welcome Greets)</strong> &amp; <strong>Speaker 2 (Room Queries)</strong>, and choose your 80mm thermal printer (or <em>Virtual PDF Preview</em> to test without hardware).
          </p>
        </div>
      </div>

      {/* Google Sheets & ResAvenue Integration Card */}
      <div className="bg-white rounded-xl border border-[#D4C0A5] p-5 sm:p-6 space-y-5 shadow-2xs">
        <div className="flex items-center gap-3 border-b border-[#E8DCC8] pb-4">
          <FileSpreadsheet className="w-6 h-6 text-[#49352A]" />
          <div>
            <h2 className="text-xl font-extrabold text-[#34251E]">
              Google Sheets &amp; ResAvenue Integration
            </h2>
            <p className="text-xs text-[#958273]">
              Link Google Sheet IDs for WhatsApp check-in leads and configure real-time ResAvenue OTA sync.
            </p>
          </div>
        </div>

        {/* WhatsApp Leads Sheet */}
        <div className="p-4 rounded-xl border border-[#E8DCC8] space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm font-extrabold text-[#34251E]">WhatsApp Leads Sheet</p>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                waSheetId ? 'bg-[#47785B]/15 text-[#2d573e]' : 'bg-[#F7F3EC] text-[#958273]'
              }`}
            >
              {waSheetId ? 'Configured' : 'Not Linked'}
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Spreadsheet ID or URL</label>
              <input
                placeholder="Paste Google Sheets URL or ID"
                value={waSheetId}
                onChange={(e) => setWaSheetId(e.target.value)}
                className="w-full px-3 py-2 border border-[#D4C0A5] bg-[#F7F3EC] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Worksheet / Tab Name</label>
              <input
                value={waTab}
                onChange={(e) => setWaTab(e.target.value)}
                className="w-full px-3 py-2 border border-[#D4C0A5] bg-[#F7F3EC] rounded-lg"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={savingWa}
            onClick={() => void saveWhatsAppSheet()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#49352A] hover:bg-[#34251E] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {savingWa ? 'Saving...' : 'Save WhatsApp Sheet'}
          </button>
        </div>

        {/* ResAvenue Real-Time Webhook */}
        <div className="p-4 rounded-xl border border-[#E8DCC8] bg-[#FFFDF9] space-y-3 text-xs">
          <p className="text-sm font-extrabold text-[#34251E]">
            ResAvenue Real-Time Bookings &amp; Webhook
          </p>

          <div className="p-2.5 rounded-lg bg-[#F7F3EC] border border-[#E8DCC8] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#958273]">
                ResAvenue Push Webhook URL
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopy('resWebhook', `${liveOrigin}/webapi/bookings-update`)
                }
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#34251E] hover:text-[#47785B] cursor-pointer"
              >
                {copiedKey === 'resWebhook' ? (
                  <>
                    <Check className="w-3 h-3 text-[#47785B]" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <p className="font-mono text-[11px] text-[#34251E] break-all select-all">
              {liveOrigin}/webapi/bookings-update
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-bold mb-1">Hotel Code</label>
              <input
                value={resHotelCode}
                onChange={(e) => setResHotelCode(e.target.value)}
                className="w-full px-3 py-2 border border-[#D4C0A5] bg-white rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">ResAvenue Username</label>
              <input
                value={resUsername}
                onChange={(e) => setResUsername(e.target.value)}
                className="w-full px-3 py-2 border border-[#D4C0A5] bg-white rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">New Password (Optional)</label>
              <input
                type="password"
                placeholder="Leave blank to keep saved"
                value={resPassword}
                onChange={(e) => setResPassword(e.target.value)}
                className="w-full px-3 py-2 border border-[#D4C0A5] bg-white rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Outbound ARI Push URL (From ResAvenue)</label>
            <input
              placeholder="Paste ResAvenue ARI inventory push endpoint when provided..."
              value={resAriPushUrl}
              onChange={(e) => setResAriPushUrl(e.target.value)}
              className="w-full px-3 py-2 border border-[#D4C0A5] bg-white rounded-lg font-mono"
            />
          </div>

          <button
            type="button"
            disabled={savingRes}
            onClick={() => void saveResAvenue()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#49352A] hover:bg-[#34251E] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {savingRes ? 'Saving...' : 'Save ResAvenue Settings'}
          </button>
        </div>
      </div>

      {/* Property Profile Card */}
      <form
        onSubmit={saveProperty}
        className="bg-white rounded-xl border border-[#D4C0A5] p-5 sm:p-6 space-y-4 shadow-2xs text-xs"
      >
        <div className="flex items-center gap-2 border-b border-[#E8DCC8] pb-3">
          <Building2 className="w-5 h-5 text-[#49352A]" />
          <h2 className="text-xl font-extrabold text-[#34251E]">Property Profile</h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold mb-1">Property Name</label>
            <input
              value={hotelName}
              onChange={(e) => setHotelName(e.target.value)}
              className="w-full px-3 py-2 border border-[#D4C0A5] bg-[#F7F3EC] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">GSTIN</label>
            <input
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="w-full px-3 py-2 border border-[#D4C0A5] bg-[#F7F3EC] rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Phone</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 border border-[#D4C0A5] bg-[#F7F3EC] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Email</label>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-[#D4C0A5] bg-[#F7F3EC] rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold mb-1">Address</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 border border-[#D4C0A5] bg-[#F7F3EC] rounded-lg"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProp}
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#49352A] hover:bg-[#34251E] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" /> {savingProp ? 'Saving...' : 'Save Property Settings'}
        </button>
      </form>
    </div>
  );
}
