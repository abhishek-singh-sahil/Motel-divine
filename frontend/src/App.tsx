import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { DashboardLayout } from './layouts/DashboardLayout';
import {
  attachQueryCachePersistence,
  hydrateQueryCache,
} from './services/queryCachePersist';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const HomeDashboardPage = lazy(() => import('./pages/HomeDashboardPage'));
const BookingStatusPage = lazy(() => import('./pages/BookingStatusPage'));
const DateWiseStatusPage = lazy(() => import('./pages/DateWiseStatusPage'));
const BookRoomPage = lazy(() => import('./pages/BookRoomPage'));
const CheckInPage = lazy(() => import('./pages/CheckInPage'));
const ServicesInitiatePage = lazy(() => import('./pages/ServicesInitiatePage'));
const CheckOutPage = lazy(() => import('./pages/CheckOutPage'));
const FolioPage = lazy(() => import('./pages/FolioPage'));
const BookingsListPage = lazy(() => import('./pages/BookingsListPage'));
const WaitingAreaPage = lazy(() => import('./pages/WaitingAreaPage'));
const HallsPage = lazy(() => import('./pages/HallsPage'));
const RestaurantPage = lazy(() => import('./pages/RestaurantPage'));
const BarPage = lazy(() => import('./pages/BarPage'));
const InvoicesPage = lazy(() => import('./pages/InvoicesPage'));
const DailyFlowPage = lazy(() => import('./pages/DailyFlowPage'));
const FinancePage = lazy(() => import('./pages/FinancePage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const HotMagHubPage = lazy(() => import('./pages/HotMagHubPage'));
const WhatsAppPage = lazy(() => import('./pages/WhatsAppPage'));
const ResAvenuePage = lazy(() => import('./pages/ResAvenuePage'));
const RoomQueriesPage = lazy(() => import('./pages/RoomQueriesPage'));
const RoomQrPage = lazy(() => import('./pages/RoomQrPage'));
const DailyOffersPage = lazy(() => import('./pages/DailyOffersPage'));
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const CompleteDataPage = lazy(() => import('./pages/CompleteDataPage'));
const OperationsPage = lazy(() => import('./pages/OperationsPage'));
const RoomsSetupPage = lazy(() => import('./pages/RoomsSetupPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const PublicRoomAssistantPage = lazy(() => import('./pages/PublicRoomAssistantPage'));
const PublicWhatsAppPage = lazy(() => import('./pages/PublicWhatsAppPage'));
const MotelMenuPage = lazy(() => import('./pages/MotelMenuPage'));
const HotmagReceptionScanPage = lazy(() => import('./pages/HotmagReceptionScanPage'));
const GuestPortalPage = lazy(() => import('./pages/GuestPortalPage'));
const GuestVoucherPage = lazy(() => import('./pages/GuestVoucherPage'));

// Socket.IO handles real-time invalidation, so keep browser memory cache hot
// for 5 min (staleTime) / 30 min (gcTime) to dramatically cut DB load!
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: 1,
    },
  },
});

hydrateQueryCache(queryClient);
if (typeof window !== 'undefined') {
  attachQueryCachePersistence(queryClient);
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading session...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function ModalScrollLock() {
  useEffect(() => {
    const syncLock = () => {
      const hasOpenModal = Array.from(document.querySelectorAll('.fixed.inset-0')).some((el) => {
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
      });
      document.documentElement.classList.toggle('modal-open', hasOpenModal);
      document.body.classList.toggle('modal-open', hasOpenModal);
    };

    syncLock();
    const observer = new MutationObserver(syncLock);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    return () => {
      observer.disconnect();
      document.documentElement.classList.remove('modal-open');
      document.body.classList.remove('modal-open');
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ModalScrollLock />
        <BrowserRouter>
          <Suspense
            fallback={<div className="p-8 text-center text-sm text-slate-500">Loading page...</div>}
          >
            <Routes>
              {/* Public Guest Routes (HotMag) */}
              <Route path="/room/:token" element={<PublicRoomAssistantPage />} />
              <Route path="/r/:token" element={<PublicRoomAssistantPage />} />
              <Route path="/wa/:slug" element={<PublicWhatsAppPage />} />
              <Route path="/motelmenu" element={<MotelMenuPage />} />
              <Route path="/hotmag-reception-scan" element={<HotmagReceptionScanPage />} />
              <Route path="/guest/:portalCode" element={<GuestPortalPage />} />
              <Route path="/guest/:portalCode/:bvSlug" element={<GuestVoucherPage />} />

              <Route path="/login" element={<LoginPage />} />
              <Route
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/home" element={<HomeDashboardPage />} />
                <Route path="/booking-status" element={<BookingStatusPage />} />
                <Route path="/datewise-status" element={<DateWiseStatusPage />} />
                <Route path="/book-room" element={<BookRoomPage />} />
                <Route path="/check-in" element={<CheckInPage />} />
                <Route path="/services" element={<ServicesInitiatePage />} />
                <Route path="/check-out" element={<CheckOutPage />} />
                <Route path="/folio/:id" element={<FolioPage />} />
                <Route path="/bookings" element={<BookingsListPage />} />
                <Route path="/waiting-area" element={<WaitingAreaPage />} />
                <Route path="/halls" element={<HallsPage />} />
                <Route path="/restaurant" element={<RestaurantPage />} />
                <Route path="/bar" element={<BarPage />} />
                <Route path="/invoices" element={<InvoicesPage />} />
                <Route path="/daily-flow" element={<DailyFlowPage />} />
                <Route path="/finance" element={<FinancePage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/hotmag" element={<HotMagHubPage />} />
                <Route path="/whatsapp" element={<WhatsAppPage />} />
                <Route path="/resavenue" element={<ResAvenuePage />} />
                <Route path="/room-queries" element={<RoomQueriesPage />} />
                <Route path="/room-qr" element={<RoomQrPage />} />
                <Route path="/offers" element={<DailyOffersPage />} />
                <Route path="/integrations" element={<IntegrationsPage />} />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/complete-data" element={<CompleteDataPage />} />
                <Route path="/operations" element={<OperationsPage />} />
                <Route path="/rooms" element={<RoomsSetupPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<Navigate to="/home" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
