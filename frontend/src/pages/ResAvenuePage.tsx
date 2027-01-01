import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Code2,
  Download,
  FileText,
  Globe,
  Loader2,
  Mail,
  Paperclip,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch, apiUrl, getAccessToken } from '../services/apiClient';

interface ResAvenueData {
  config: {
    enabled: boolean;
    hotelCode: string;
    hotelName: string;
    autoSyncInventory: boolean;
    lastSyncAt: string | null;
    lastSyncStatus: string;
  };
  logs: {
    id: string;
    bookingRef: string;
    otaId: string;
    resStatus: string;
    channel: string;
    guestName: string;
    phone: string;
    roomType: string;
    roomTypeCode: string;
    ratePlanCode: string;
    numberOfUnits: number;
    checkIn: string;
    checkOut: string;
    amount: number;
    payableToHotel: number;
    payStatus: string;
    assignedRooms: string;
    syncStatus: string;
    errorMessage: string;
    rawXml: string;
    responseXml: string;
    bookingId: string | null;
    receivedAt: string;
  }[];
}

interface EmailAttachment {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

interface BookingEmailRow {
  id: string;
  fromName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  snippet: string;
  bodyText: string;
  bodyHtml: string;
  bookingRef: string;
  receivedAt: string;
  hasPdf: boolean;
  attachments: EmailAttachment[];
}

interface BookingEmailsResponse {
  status: {
    configured: boolean;
    host: string;
    user: string;
    authMode: string;
    lastSyncAt: string | null;
    lastSyncError: string;
  };
  emails: BookingEmailRow[];
}

export default function ResAvenuePage() {
  const navigate = useNavigate();
  const { socket } = useAuth();
  const [tab, setTab] = useState<'INBOUND' | 'EMAILS'>('INBOUND');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [xmlModal, setXmlModal] = useState<{ title: string; content: string } | null>(null);

  // Booking Email Details state
  const [emailSearch, setEmailSearch] = useState('');
  const [syncingEmails, setSyncingEmails] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<BookingEmailRow | null>(null);
  const [emailViewMode, setEmailViewMode] = useState<'html' | 'text'>('html');
  const [pdfModal, setPdfModal] = useState<{
    filename: string;
    blobUrl: string;
  } | null>(null);
  const [loadingPdfId, setLoadingPdfId] = useState<string | null>(null);

  const { data, refetch } = useQuery({
    queryKey: ['resavenue-logs'],
    queryFn: () => apiFetch<ResAvenueData>('/api/channels/resavenue/logs'),
  });

  const {
    data: emailsData,
    refetch: refetchEmails,
    isFetching: emailsLoading,
  } = useQuery({
    queryKey: ['booking-emails', emailSearch],
    queryFn: () =>
      apiFetch<BookingEmailsResponse>(
        `/api/channels/booking-emails${emailSearch.trim() ? `?search=${encodeURIComponent(emailSearch.trim())}` : ''}`,
      ),
    enabled: tab === 'EMAILS',
  });

  useEffect(() => {
    if (!socket) return;
    const onEmailUpdate = () => void refetchEmails();
    const onResUpdate = () => void refetch();
    socket.on('booking-emails:updated', onEmailUpdate);
    socket.on('resavenue:booking', onResUpdate);
    return () => {
      socket.off('booking-emails:updated', onEmailUpdate);
      socket.off('resavenue:booking', onResUpdate);
    };
  }, [socket, refetchEmails, refetch]);

  useEffect(() => {
    return () => {
      if (pdfModal?.blobUrl) URL.revokeObjectURL(pdfModal.blobUrl);
    };
  }, [pdfModal]);

  const flash = (type: 'ok' | 'err', text: string) => {
    setStatusMsg({ type, text });
    window.setTimeout(() => setStatusMsg(null), 4500);
  };

  const handleSyncEmails = async () => {
    setSyncingEmails(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        '/api/channels/booking-emails/sync',
        { method: 'POST' },
      );
      flash(res.ok ? 'ok' : 'err', res.message);
      await refetchEmails();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Email sync failed.');
    } finally {
      setSyncingEmails(false);
    }
  };

  const openPdfAttachment = async (emailId: string, att: EmailAttachment) => {
    setLoadingPdfId(att.id);
    try {
      const token = getAccessToken();
      const resp = await fetch(
        apiUrl(`/api/channels/booking-emails/${encodeURIComponent(emailId)}/attachments/${encodeURIComponent(att.id)}`),
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          credentials: 'include',
        },
      );
      if (!resp.ok) throw new Error(`Failed to load PDF (${resp.status})`);
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      setPdfModal({ filename: att.filename, blobUrl });
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not open PDF attachment.');
    } finally {
      setLoadingPdfId(null);
    }
  };

  const closePdfModal = () => {
    if (pdfModal?.blobUrl) URL.revokeObjectURL(pdfModal.blobUrl);
    setPdfModal(null);
  };

  const fmtSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="w-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Globe className="w-5 h-5 text-indigo-600" />
            ResAvenue OTA &amp; Booking Emails
          </h1>
          <p className="text-xs text-slate-500">
            Hotel Code: <strong>{data?.config.hotelCode || '260'}</strong> · Automatic real-time
            availability &amp; rate sync runs in the background.
          </p>
        </div>

        {/* Clean 2-tab switcher (Outbound Logs, API Settings & Rate Plan Mapping removed from UI) */}
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTab('INBOUND')}
            className={`px-3.5 py-2 rounded-lg font-semibold cursor-pointer ${
              tab === 'INBOUND'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Inbound Bookings ({data?.logs.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('EMAILS')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer ${
              tab === 'EMAILS'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            Booking Email Details ({emailsData?.emails.length ?? 0})
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* TAB 1: Inbound ResAvenue Bookings */}
      {tab === 'INBOUND' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2.5 text-left">Received</th>
                <th className="p-2.5 text-left">Ref / Channel</th>
                <th className="p-2.5 text-left">Guest</th>
                <th className="p-2.5 text-left">Category / Units</th>
                <th className="p-2.5 text-left">Dates</th>
                <th className="p-2.5 text-left">Assigned Room</th>
                <th className="p-2.5 text-right">Amount</th>
                <th className="p-2.5 text-left">Status</th>
                <th className="p-2.5 text-right">XML</th>
              </tr>
            </thead>
            <tbody>
              {(data?.logs ?? []).map((log) => (
                <tr key={log.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                  <td className="p-2.5 whitespace-nowrap text-slate-600">
                    {new Date(log.receivedAt).toLocaleString('en-IN')}
                  </td>
                  <td className="p-2.5">
                    <div className="font-mono font-bold text-slate-900">{log.bookingRef}</div>
                    <div className="text-[11px] text-slate-500">{log.channel}</div>
                  </td>
                  <td className="p-2.5">
                    <div className="font-semibold text-slate-900">{log.guestName}</div>
                    <div className="text-[11px] text-slate-500">{log.phone || '—'}</div>
                  </td>
                  <td className="p-2.5">
                    <div className="font-semibold">{log.roomType}</div>
                    <div className="text-[11px] text-slate-500">
                      {log.numberOfUnits} unit(s) {log.roomTypeCode ? `· ${log.roomTypeCode}` : ''}
                    </div>
                  </td>
                  <td className="p-2.5 whitespace-nowrap">
                    {log.checkIn} → {log.checkOut}
                  </td>
                  <td className="p-2.5">
                    {log.bookingId ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/folio/${log.bookingId}`)}
                        className="font-bold text-indigo-700 hover:underline cursor-pointer"
                      >
                        Room {log.assignedRooms || 'Open'}
                      </button>
                    ) : (
                      <span className="text-slate-400">{log.assignedRooms || '—'}</span>
                    )}
                  </td>
                  <td className="p-2.5 text-right font-bold tabular-nums">
                    ₹{Number(log.amount || 0).toFixed(2)}
                  </td>
                  <td className="p-2.5">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        log.syncStatus === 'SUCCESS'
                          ? 'bg-emerald-100 text-emerald-700'
                          : log.syncStatus === 'DUPLICATE_IGNORED'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {log.syncStatus}
                    </span>
                    {log.errorMessage && (
                      <div className="text-[10px] text-rose-600 mt-0.5 max-w-[180px] truncate">
                        {log.errorMessage}
                      </div>
                    )}
                  </td>
                  <td className="p-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setXmlModal({
                          title: `ResAvenue XML — ${log.bookingRef}`,
                          content: log.rawXml,
                        })
                      }
                      className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                      title="Inspect XML"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {(data?.logs ?? []).length === 0 && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400">
                    No inbound ResAvenue bookings received yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: Booking Email Details (Free IMAP + Full Mail Popup + In-App PDF Viewer) */}
      {tab === 'EMAILS' && (
        <div className="space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[11px] ${
                  emailsData?.status.configured
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    emailsData?.status.configured ? 'bg-emerald-600' : 'bg-amber-600'
                  }`}
                />
                {emailsData?.status.configured
                  ? `IMAP Connected · ${emailsData.status.user}`
                  : 'IMAP Setup Pending (add credentials in server .env)'}
              </span>
              {emailsData?.status.lastSyncAt && (
                <span className="text-[11px] text-slate-500">
                  Last checked: {new Date(emailsData.status.lastSyncAt).toLocaleTimeString('en-IN')}
                </span>
              )}
              {emailsData?.status.lastSyncError && (
                <span className="text-[11px] font-semibold text-rose-600">
                  {emailsData.status.lastSyncError}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={emailSearch}
                  onChange={(e) => setEmailSearch(e.target.value)}
                  placeholder="Search booking, guest, OTA, ref, PDF…"
                  className="pl-8 pr-7 py-1.5 border border-slate-300 rounded-lg text-xs w-full sm:w-64 focus:outline-none focus:border-indigo-500"
                />
                {emailSearch && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setEmailSearch('')}
                    className="p-0.5 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={syncingEmails}
                onClick={() => void handleSyncEmails()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingEmails ? 'animate-spin' : ''}`} />
                {syncingEmails ? 'Syncing…' : 'Sync Now'}
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2.5 text-left">Received</th>
                  <th className="p-2.5 text-left">From</th>
                  <th className="p-2.5 text-left">Subject &amp; Preview</th>
                  <th className="p-2.5 text-left">Booking Ref</th>
                  <th className="p-2.5 text-center">PDF</th>
                </tr>
              </thead>
              <tbody>
                {emailsLoading && !emailsData ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400">
                      Loading booking emails…
                    </td>
                  </tr>
                ) : (emailsData?.emails ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 space-y-1">
                      <div className="font-semibold text-slate-600">No booking emails saved yet.</div>
                      <div className="text-[11px]">
                        {emailsData?.status.configured
                          ? 'Click "Sync Now" to check your mailbox immediately.'
                          : 'Once IMAP credentials are added to the server .env, booking emails & PDFs appear here automatically.'}
                      </div>
                    </td>
                  </tr>
                ) : (
                  (emailsData?.emails ?? []).map((em) => {
                    const isSimplotel =
                      em.fromEmail.toLowerCase().includes('simplotel') ||
                      em.fromEmail.toLowerCase().includes('simpotel');
                    const isCancellation = /cancel/i.test(em.subject);
                    return (
                      <tr
                        key={em.id}
                        onClick={() => {
                          setSelectedEmail(em);
                          setEmailViewMode(em.bodyHtml ? 'html' : 'text');
                        }}
                        title="Click row to open full email"
                        className="border-t border-slate-100 hover:bg-indigo-50/50 cursor-pointer transition-colors"
                      >
                        <td className="p-2.5 whitespace-nowrap text-slate-600">
                          {new Date(em.receivedAt).toLocaleString('en-IN')}
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isSimplotel
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                              }`}
                            >
                              {isSimplotel ? 'Simplotel' : 'ResAvenue'}
                            </span>
                            {isCancellation && (
                              <span className="inline-flex px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold uppercase">
                                Cancelled
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{em.fromEmail}</div>
                        </td>
                        <td className="p-2.5 max-w-md">
                          <div className="font-bold text-slate-900 truncate">{em.subject}</div>
                          {em.snippet && (
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {em.snippet}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          {em.bookingRef ? (
                            <span className="font-mono font-bold text-[11px] bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded">
                              {em.bookingRef}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="p-2.5 text-center whitespace-nowrap">
                          {em.attachments.length > 0 ? (
                            <div className="inline-flex flex-wrap justify-center gap-1">
                              {em.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  disabled={loadingPdfId === att.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void openPdfAttachment(em.id, att);
                                  }}
                                  title={`Open PDF only: ${att.filename}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 font-bold text-[11px] cursor-pointer transition disabled:opacity-60"
                                >
                                  {loadingPdfId === att.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Paperclip className="w-3 h-3" />
                                  )}
                                  <span className="max-w-[130px] truncate">{att.filename}</span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full Email Content Popup */}
      {selectedEmail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setSelectedEmail(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm font-bold break-words">{selectedEmail.subject}</h2>
                <div className="text-[11px] text-slate-300 mt-1 space-y-0.5">
                  <div>
                    <strong>From:</strong> {selectedEmail.fromName}{' '}
                    {selectedEmail.fromEmail ? `<${selectedEmail.fromEmail}>` : ''}
                  </div>
                  <div>
                    <strong>Date:</strong> {new Date(selectedEmail.receivedAt).toLocaleString('en-IN')}
                    {selectedEmail.bookingRef ? (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-500/30 font-mono text-indigo-100">
                        Ref: {selectedEmail.bookingRef}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmail(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Close email"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Attached PDFs Strip */}
            {selectedEmail.attachments.length > 0 && (
              <div className="bg-rose-50/70 border-b border-rose-200 px-5 py-2.5 flex flex-wrap items-center gap-2 shrink-0">
                <span className="text-[11px] font-bold text-rose-900 flex items-center gap-1 mr-1">
                  <Paperclip className="w-3.5 h-3.5" /> Attached PDFs:
                </span>
                {selectedEmail.attachments.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    disabled={loadingPdfId === att.id}
                    onClick={() => void openPdfAttachment(selectedEmail.id, att)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {loadingPdfId === att.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    <span className="max-w-[220px] truncate">{att.filename}</span>
                    <span className="text-[10px] text-rose-500">({fmtSize(att.sizeBytes)})</span>
                  </button>
                ))}
              </div>
            )}

            {/* Toggle HTML vs Plain Text */}
            {selectedEmail.bodyHtml && selectedEmail.bodyText && (
              <div className="px-5 py-2 border-b border-slate-200 flex items-center gap-2 text-xs bg-slate-50 shrink-0">
                <button
                  type="button"
                  onClick={() => setEmailViewMode('html')}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    emailViewMode === 'html'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-300 text-slate-700'
                  }`}
                >
                  Full HTML View
                </button>
                <button
                  type="button"
                  onClick={() => setEmailViewMode('text')}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    emailViewMode === 'text'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-300 text-slate-700'
                  }`}
                >
                  Plain Text
                </button>
              </div>
            )}

            {/* Sandboxed Email Body */}
            <div className="flex-1 overflow-auto bg-white">
              {emailViewMode === 'html' && selectedEmail.bodyHtml ? (
                <iframe
                  title="Email Content"
                  sandbox=""
                  srcDoc={selectedEmail.bodyHtml}
                  className="w-full min-h-[420px] h-[60vh] border-0 bg-white"
                />
              ) : (
                <pre className="p-5 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
                  {selectedEmail.bodyText || '(Empty email body)'}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* In-App Attached PDF Viewer Modal */}
      {pdfModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3 backdrop-blur-xs"
          onClick={closePdfModal}
        >
          <div
            className="w-full max-w-5xl h-[90vh] flex flex-col bg-slate-900 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 flex items-center justify-between gap-2 text-white border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2 min-w-0 text-xs font-bold">
                <FileText className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="truncate">{pdfModal.filename}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={pdfModal.blobUrl}
                  download={pdfModal.filename}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={closePdfModal}
                  className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                  aria-label="Close PDF"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              title={pdfModal.filename}
              src={pdfModal.blobUrl}
              className="flex-1 w-full bg-white border-0"
            />
          </div>
        </div>
      )}

      {/* Inbound XML Inspector Modal */}
      {xmlModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setXmlModal(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] bg-white rounded-xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between text-xs font-bold">
              <span>{xmlModal.title}</span>
              <button
                type="button"
                onClick={() => setXmlModal(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono overflow-auto whitespace-pre-wrap break-all text-slate-800">
              {xmlModal.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
