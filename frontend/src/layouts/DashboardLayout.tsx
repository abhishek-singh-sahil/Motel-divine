import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  BedDouble,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ClipboardList,
  Clock,
  ConciergeBell,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Globe,
  Hotel,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PartyPopper,
  QrCode,
  Radio,
  Shield,
  Tag,
  Users,
  Utensils,
  Wine,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../services/apiClient';

interface NavSection {
  title: string;
  items: { to: string; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Front Desk',
    items: [
      { to: '/home', label: 'Home / Room Grid', icon: LayoutDashboard },
      { to: '/booking-status', label: 'Room Booking Status', icon: CalendarDays },
      { to: '/datewise-status', label: 'Today / Date Status', icon: ClipboardList },
      { to: '/book-room', label: 'Book Room', icon: BedDouble },
      { to: '/check-in', label: 'Check In', icon: CheckSquare },
      { to: '/services', label: 'Services', icon: ConciergeBell },
      { to: '/check-out', label: 'Check Out', icon: LogOut },
      { to: '/waiting-area', label: 'Waiting Area', icon: Clock },
      { to: '/bookings', label: 'Booking Mngmnt', icon: FileText },
    ],
  },
  {
    title: 'HotMag & Channels',
    items: [
      { to: '/hotmag', label: 'HotMag Live Hub', icon: Radio },
      { to: '/whatsapp', label: 'WhatsApp Setup & Logs', icon: MessageSquare },
      { to: '/resavenue', label: 'ResAvenue OTA', icon: Globe },
      { to: '/room-qr', label: 'Rooms & Tables QR', icon: QrCode },
      { to: '/offers', label: 'Daily Offers & Menu', icon: Tag },
      { to: '/integrations', label: 'Sheets & Reception App', icon: FileSpreadsheet },
    ],
  },
  {
    title: 'Banquet & POS',
    items: [
      { to: '/halls', label: 'Halls & Party Mngmnt', icon: PartyPopper },
      { to: '/restaurant', label: 'Restaurant & KOT', icon: Utensils },
      { to: '/bar', label: 'Bar POS & Stock', icon: Wine },
    ],
  },
  {
    title: 'Billing & Reports',
    items: [
      { to: '/invoices', label: 'Invoices & Unpaid', icon: CreditCard },
      { to: '/daily-flow', label: 'Daily Flow', icon: BarChart3 },
      { to: '/finance', label: 'Daily Expense & Advance', icon: FileText },
      { to: '/reports', label: 'Reports & Revenue', icon: BarChart3 },
    ],
  },
  {
    title: 'CRM & Setup',
    items: [
      { to: '/customers', label: 'Customers & Data Well', icon: Users },
      { to: '/complete-data', label: 'Complete Data', icon: BarChart3 },
      { to: '/operations', label: 'Tasks, Complaints & Tel', icon: ClipboardList },
      { to: '/rooms', label: 'Room Setup', icon: Hotel },
      { to: '/admin', label: 'Admin & OTA Rates', icon: Shield },
    ],
  },
];

const SIDEBAR_KEY = 'hms_sidebar_open';

export function DashboardLayout() {
  const { user, logout, socket } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const showBackToDashboard =
    location.pathname !== '/home' && !location.pathname.startsWith('/folio/');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    const saved = localStorage.getItem(SIDEBAR_KEY);
    return saved === null ? false : saved === 'true';
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('en-GB', { hour12: false }),
  );

  const { data: countsData } = useQuery({
    queryKey: ['header-counts'],
    queryFn: () =>
      apiFetch<{
        stats: { newWhatsAppLeads: number; newRoomQueries: number; waitingAreaCount?: number };
      }>('/api/dashboard'),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!socket) return;
    const onCountChange = () => {
      void queryClient.invalidateQueries({ queryKey: ['header-counts'] });
    };
    socket.on('waiting-area:updated', onCountChange);
    socket.on('rooms:updated', onCountChange);
    socket.on('whatsapp:lead', onCountChange);
    socket.on('room:query', onCountChange);
    return () => {
      socket.off('waiting-area:updated', onCountChange);
      socket.off('rooms:updated', onCountChange);
      socket.off('whatsapp:lead', onCountChange);
      socket.off('room:query', onCountChange);
    };
  }, [socket, queryClient]);

  useEffect(() => {
    const t = setInterval(
      () => setClock(new Date().toLocaleTimeString('en-GB', { hour12: false })),
      1000,
    );
    return () => clearInterval(t);
  }, []);

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_KEY, String(next));
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '[' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
      ) {
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderNav = (onSelect?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
      {NAV_SECTIONS.map((section) => (
        <div key={section.title}>
          <div className="px-2.5 mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {section.title}
          </div>
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onSelect}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                        : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.to === '/waiting-area' && (countsData?.stats.waitingAreaCount ?? 0) > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shrink-0">
                      {countsData?.stats.waitingAreaCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#E4E7ED] text-slate-900 relative">
      {/* Unified Fast Traveling + Morphing Hamburger (≡) <-> Left Arrow (<-) Toggle on Desktop */}
      <button
        type="button"
        onClick={toggleSidebar}
        title={sidebarOpen ? 'Collapse sidebar ([)' : 'Open sidebar ([)'}
        aria-label={sidebarOpen ? 'Collapse sidebar' : 'Open sidebar'}
        className="no-print hidden lg:flex fixed top-2 z-50 h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 focus:outline-none cursor-pointer"
        style={{
          left: sidebarOpen ? '198px' : '12px',
          transition: 'left 260ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms ease',
        }}
      >
        <span className="relative block w-[18px] h-[16px]" aria-hidden="true">
          {/* Top line -> Upper wing of Left Arrow */}
          <span
            className="absolute left-0 top-1/2 -mt-[1px] h-[2px] rounded-full bg-white"
            style={{
              transformOrigin: '1.5px center',
              width: sidebarOpen ? '10px' : '18px',
              transform: sidebarOpen
                ? 'translate(0px, 0px) rotate(-42deg)'
                : 'translate(0px, -5.5px) rotate(0deg)',
              transition:
                'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          {/* Middle line -> Horizontal tail of Left Arrow */}
          <span
            className="absolute left-0 top-1/2 -mt-[1px] h-[2px] rounded-full bg-white"
            style={{
              width: sidebarOpen ? '16px' : '18px',
              transform: sidebarOpen ? 'translate(1px, 0px)' : 'translate(0px, 0px)',
              transition:
                'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          {/* Bottom line -> Lower wing of Left Arrow */}
          <span
            className="absolute left-0 top-1/2 -mt-[1px] h-[2px] rounded-full bg-white"
            style={{
              transformOrigin: '1.5px center',
              width: sidebarOpen ? '10px' : '18px',
              transform: sidebarOpen
                ? 'translate(0px, 0px) rotate(42deg)'
                : 'translate(0px, 5.5px) rotate(0deg)',
              transition:
                'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </span>
      </button>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`no-print hidden lg:flex flex-col lg:sticky lg:top-0 lg:h-screen bg-slate-900 text-slate-100 border-r border-slate-800 shrink-0 ${
          sidebarOpen ? 'w-60' : 'w-0 overflow-hidden border-r-0'
        }`}
        style={{
          transition: 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div className="h-12 pl-3 pr-11 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs shrink-0">
              MD
            </div>
            <div className="truncate">
              <div className="text-xs font-bold text-white truncate">Motel Divine</div>
              <div className="text-[10px] text-slate-400 truncate">HMS + HotMag</div>
            </div>
          </div>
        </div>
        {renderNav()}
        <div className="p-2.5 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-white truncate">{user?.fullName}</div>
            <div className="text-[10px] text-amber-400">{user?.role}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/45 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-slate-900 text-slate-100 flex flex-col h-full">
            <div className="h-12 px-3 flex items-center justify-between border-b border-slate-800">
              <span className="text-sm font-bold text-white">Motel Divine HMS</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Dark Navy Top Header matching Image 1 */}
        <header className="no-print h-12 bg-[#162968] text-white px-3 sm:px-5 flex items-center justify-between gap-3 sticky top-0 z-30 shadow-sm">
          <div
            className={`flex items-center gap-3 ${sidebarOpen ? 'lg:pl-0' : 'lg:pl-9'}`}
            style={{ transition: 'padding-left 260ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          >
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded hover:bg-white/10"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <NavLink to="/home" className="text-sm font-semibold tracking-tight text-white">
              Motel Divine International
            </NavLink>
          </div>

          <div className="hidden sm:flex items-center gap-2 px-4 py-1 rounded-lg bg-[#0d1942] border border-amber-400/50 shadow-inner font-mono text-base md:text-lg font-black tracking-widest text-amber-300 tabular-nums">
            <span>{clock}</span>
            <span className="text-[11px] font-bold tracking-wider text-white/85">IST</span>
          </div>

          <div className="flex items-center gap-3 sm:gap-5 text-xs">
            <NavLink
              to="/home"
              className={({ isActive }) =>
                `py-1 font-medium transition-colors ${
                  isActive ? 'border-b-2 border-white text-white' : 'text-slate-200 hover:text-white'
                }`
              }
            >
              Rooms
            </NavLink>
            <NavLink
              to="/booking-status"
              className={({ isActive }) =>
                `py-1 font-medium transition-colors ${
                  isActive ? 'border-b-2 border-white text-white' : 'text-slate-200 hover:text-white'
                }`
              }
            >
              Room Booking Status
            </NavLink>
            <NavLink
              to="/whatsapp"
              className="inline-flex items-center gap-1.5 py-1 font-medium text-slate-200 hover:text-white"
            >
              <span>WhatsApp</span>
              <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-bold">
                {countsData?.stats.newWhatsAppLeads ?? 0}
              </span>
            </NavLink>
            <NavLink
              to="/room-queries"
              className="hidden md:inline-flex items-center gap-1.5 py-1 font-medium text-slate-200 hover:text-white"
            >
              <span>Room Queries</span>
              <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-bold">
                {countsData?.stats.newRoomQueries ?? 0}
              </span>
            </NavLink>
            <button
              type="button"
              onClick={handleLogout}
              className="p-1.5 rounded hover:bg-white/10 text-slate-200 hover:text-white cursor-pointer"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-3 max-w-full overflow-x-hidden">
          {showBackToDashboard && (
            <div className="no-print mb-3">
              <button
                type="button"
                onClick={() => navigate('/home')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Back to Dashboard
              </button>
            </div>
          )}
          <Outlet />
        </main>

        <footer className="no-print mt-auto border-t border-slate-200 bg-white px-3 py-1.5 text-center text-xs text-slate-500">
          © 2026 Motel Divine International. All rights reserved. | Developed by{' '}
          <a
            href="https://wa.me/916204635073"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-emerald-700 hover:underline"
          >
            Abhishek Singh Sahil (+91 6204635073)
          </a>
        </footer>
      </div>
    </div>
  );
}
