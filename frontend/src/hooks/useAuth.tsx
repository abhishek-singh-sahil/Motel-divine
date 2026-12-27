import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { apiFetch, getAccessToken, setAccessToken, setMutationListener } from '../services/apiClient';
import { clearPersistedQueryCache } from '../services/queryCachePersist';
import type { AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (userId: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  socket: Socket | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const invalidateTimerRef = useRef<number | null>(null);
  const pendingPrefixesRef = useRef<Set<string>>(new Set());

  const scheduleInvalidatePrefixes = useCallback(
    (prefixes: string[]) => {
      for (const p of prefixes) pendingPrefixesRef.current.add(p);
      if (invalidateTimerRef.current !== null) {
        window.clearTimeout(invalidateTimerRef.current);
      }
      invalidateTimerRef.current = window.setTimeout(() => {
        invalidateTimerRef.current = null;
        const toInvalidate = Array.from(pendingPrefixesRef.current);
        pendingPrefixesRef.current.clear();
        if (toInvalidate.length === 0 || toInvalidate.includes('*')) {
          void queryClient.invalidateQueries({ refetchType: 'active' });
          return;
        }
        for (const prefix of toInvalidate) {
          void queryClient.invalidateQueries({
            refetchType: 'active',
            predicate: (query) => {
              const first = String(query.queryKey[0] ?? '');
              return first === prefix || first.startsWith(prefix);
            },
          });
        }
      }, 60);
    },
    [queryClient],
  );

  // Fallback for local mutations via apiFetch: only refresh active views gently
  const scheduleInvalidateAll = useCallback(() => {
    scheduleInvalidatePrefixes(['*']);
  }, [scheduleInvalidatePrefixes]);

  useEffect(() => {
    setMutationListener(() => {
      // Do NOT nuke static reference caches after every minor mutation;
      // socket events handle targeted cross-device updates cleanly.
    });
    return () => {
      setMutationListener(null);
      if (invalidateTimerRef.current !== null) {
        window.clearTimeout(invalidateTimerRef.current);
      }
    };
  }, [scheduleInvalidateAll]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!getAccessToken()) {
        if (active) setLoading(false);
        return;
      }
      try {
        const res = await apiFetch<{ user: AuthUser }>('/api/auth/me');
        if (active) setUser(res.user);
      } catch {
        setAccessToken(null);
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setSocket((prev) => {
        prev?.disconnect();
        return null;
      });
      return;
    }

    const socketUrl =
      (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '').replace(/\/$/, '') ||
      '/';
    const s = io(socketUrl, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    const onRoomsUpdated = () =>
      scheduleInvalidatePrefixes(['dashboard', 'tape-chart', 'bookings', 'admin-rooms', 'datewise-status', 'booked-for-checkin']);
    const onBookingUpdated = (payload?: { bookingId?: string }) =>
      scheduleInvalidatePrefixes([
        payload?.bookingId ? 'folio' : 'bookings',
        'dashboard',
        'bookings',
        'datewise-status',
        'daily-flow',
        'expenses',
      ]);
    const onFinanceUpdated = () =>
      scheduleInvalidatePrefixes(['daily-flow', 'expenses', 'advance-money', 'invoices', 'reports']);
    const onWhatsApp = () =>
      scheduleInvalidatePrefixes(['whatsapp', 'customer-logs', 'checkin-wp', 'dashboard']);
    const onResAvenue = () =>
      scheduleInvalidatePrefixes(['resavenue', 'dashboard', 'bookings', 'tape-chart']);
    const onRoomQuery = () => scheduleInvalidatePrefixes(['room-queries', 'dashboard']);
    const onFoodOrder = () => scheduleInvalidatePrefixes(['external-orders', 'dashboard']);
    const onMutated = (payload?: { path?: string }) => {
      const p = String(payload?.path || '');
      if (p.includes('/bookings')) return onBookingUpdated();
      if (p.includes('/admin/room-categories'))
        return scheduleInvalidatePrefixes(['admin-room-categories', 'admin-rooms', 'resavenue']);
      if (p.includes('/admin/rooms'))
        return scheduleInvalidatePrefixes(['admin-rooms', 'dashboard', 'tape-chart']);
      if (p.includes('/admin/settings')) return scheduleInvalidatePrefixes(['admin-settings']);
      if (p.includes('/admin/users')) return scheduleInvalidatePrefixes(['admin-users']);
      if (p.includes('/pos/meals')) return scheduleInvalidatePrefixes(['pos-meals']);
      if (p.includes('/pos/restaurant')) return scheduleInvalidatePrefixes(['restaurant']);
      if (p.includes('/pos/bar')) return scheduleInvalidatePrefixes(['bar']);
      if (p.includes('/halls'))
        return scheduleInvalidatePrefixes(['hall', 'dashboard', 'tape-chart', 'party-plans']);
      if (p.includes('/crm/customers')) return scheduleInvalidatePrefixes(['customers', 'crm-customers']);
      if (p.includes('/crm/tasks')) return scheduleInvalidatePrefixes(['tasks', 'dashboard']);
      if (p.includes('/crm/complaints')) return scheduleInvalidatePrefixes(['crm-complaints', 'complaints']);
      if (p.includes('/finance')) return onFinanceUpdated();
      if (p.includes('/channels/offers')) return scheduleInvalidatePrefixes(['daily-offers']);
      if (p.includes('/channels/resavenue')) return onResAvenue();
      if (p.includes('/channels/')) return onWhatsApp();
      return scheduleInvalidatePrefixes(['dashboard']);
    };

    s.on('connect', scheduleInvalidateAll);
    s.on('hms:mutated', onMutated);
    s.on('rooms:updated', onRoomsUpdated);
    s.on('booking:updated', onBookingUpdated);
    s.on('finance:updated', onFinanceUpdated);
    s.on('whatsapp:lead', onWhatsApp);
    s.on('log:created', onWhatsApp);
    s.on('log:updated', onWhatsApp);
    s.on('resavenue:booking', onResAvenue);
    s.on('resavenue:synced', onResAvenue);
    s.on('room:query', onRoomQuery);
    s.on('room:query-updated', onRoomQuery);
    s.on('food:order', onFoodOrder);
    setSocket(s);

    return () => {
      s.off('connect', scheduleInvalidateAll);
      s.off('hms:mutated', onMutated);
      s.off('rooms:updated', onRoomsUpdated);
      s.off('booking:updated', onBookingUpdated);
      s.off('finance:updated', onFinanceUpdated);
      s.off('whatsapp:lead', onWhatsApp);
      s.off('log:created', onWhatsApp);
      s.off('log:updated', onWhatsApp);
      s.off('resavenue:booking', onResAvenue);
      s.off('resavenue:synced', onResAvenue);
      s.off('room:query', onRoomQuery);
      s.off('room:query-updated', onRoomQuery);
      s.off('food:order', onFoodOrder);
      s.disconnect();
    };
  }, [user?.id, scheduleInvalidateAll, scheduleInvalidatePrefixes]);

  const login = useCallback(async (userId: string, password: string) => {
    const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ userId, password }),
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setAccessToken(null);
      clearPersistedQueryCache();
      queryClient.clear();
      setUser(null);
    }
  }, [queryClient]);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, socket }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
