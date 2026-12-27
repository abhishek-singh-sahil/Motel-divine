import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, MessageSquare } from 'lucide-react';
import { apiUrl } from '../services/apiClient';

interface PublicWaMeta {
  slug: string;
  businessName: string;
  businessPhone: string;
  defaultMessage: string;
  greetingMessage: string;
  offer?: { title: string; discountText: string; validHours: string } | null;
}

export default function PublicWhatsAppPage() {
  const { slug } = useParams<{ slug: string }>();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);

  const { data } = useQuery({
    queryKey: ['public-wa', slug],
    queryFn: async () => {
      const res = await fetch(apiUrl(`/api/channels/public/wa/${encodeURIComponent(slug || 'motel-divine')}`));
      return res.json() as Promise<PublicWaMeta>;
    },
  });

  const waDigits = (data?.businessPhone || '').replace(/\D/g, '');
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        message.trim() || data?.defaultMessage || 'Hello, I visited Motel Divine International.',
      )}`
    : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(apiUrl('/api/channels/webhooks/whatsapp'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, phone, message, source: 'WHATSAPP_QR' }),
    });
    if (res.ok) setDone(true);
  };

  return (
    <div className="min-h-screen bg-[#f7f3ec] text-[#302720] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#d4c0a5] shadow-lg overflow-hidden text-xs">
        <div className="bg-[#49352a] text-[#f7f3ec] p-5 text-center space-y-1">
          <MessageSquare className="w-8 h-8 text-[#e8dcc8] mx-auto" />
          <h1 className="text-lg font-extrabold">{data?.businessName || 'Motel Divine International'}</h1>
          <p className="text-[11px] text-[#e8dcc8]">
            {data?.defaultMessage || 'Connect with us directly on WhatsApp'}
          </p>
        </div>

        <div className="p-5 space-y-3.5">
          {data?.offer && (
            <div className="p-3 rounded-xl bg-[#e8dcc8] border border-[#d4c0a5]">
              <div className="font-extrabold text-[#34251e]">{data.offer.title}</div>
              <div className="text-[#49352a] font-semibold">{data.offer.discountText}</div>
              <div className="text-[10px] text-[#958273] mt-0.5">Valid: {data.offer.validHours}</div>
            </div>
          )}

          {done ? (
            <div className="p-4 rounded-xl bg-[#f7f3ec] border border-[#47785b]/40 text-center space-y-2.5">
              <CheckCircle2 className="w-9 h-9 text-[#47785b] mx-auto" />
              <div className="font-extrabold text-[#302720]">
                Enquiry Logged! Reception will assist you shortly.
              </div>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#47785b] text-white font-bold"
                >
                  Open WhatsApp Chat <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                required
                placeholder="Your Full Name *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#d4c0a5] bg-[#f7f3ec] rounded-xl"
              />
              <input
                required
                placeholder="WhatsApp Mobile Number *"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#d4c0a5] bg-[#f7f3ec] rounded-xl"
              />
              <textarea
                rows={3}
                placeholder="Check-in date, nights & room request..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#d4c0a5] bg-[#f7f3ec] rounded-xl"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#49352a] hover:bg-[#34251e] text-[#f7f3ec] font-bold cursor-pointer"
              >
                Start WhatsApp Booking
              </button>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2 rounded-xl bg-[#e8dcc8] hover:bg-[#d4c0a5] text-[#34251e] font-bold flex items-center justify-center gap-1.5"
                >
                  Chat Directly on WhatsApp <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
