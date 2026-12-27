import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { apiFetch, getAccessToken, setAccessToken, setMutationListener } from '../services/apiClient';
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

  const scheduleInvalidateAll = useCallback(() => {
    if (invalidateTimerRef.current !== null) {
      window.clearTimeout(invalidateTimerRef.current);
    }
    invalidateTimerRef.current = window.setTimeout(() => {
      invalidateTimerRef.current = null;
      void queryClient.invalidateQueries({ refetchType: 'active' });
    }, 60);
  }, [queryClient]);

  useEffect(() => {
    setMutationListener(scheduleInvalidateAll);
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
    s.on('connect', scheduleInvalidateAll);
    s.on('hms:mutated', scheduleInvalidateAll);
    s.on('rooms:updated', scheduleInvalidateAll);
    s.on('booking:updated', scheduleInvalidateAll);
    s.on('whatsapp:lead', scheduleInvalidateAll);
    s.on('resavenue:booking', scheduleInvalidateAll);
    s.on('room:query', scheduleInvalidateAll);
    s.on('room:query-updated', scheduleInvalidateAll);
    s.on('food:order', scheduleInvalidateAll);
    setSocket(s);

    return () => {
      s.off('connect', scheduleInvalidateAll);
      s.off('hms:mutated', scheduleInvalidateAll);
      s.off('rooms:updated', scheduleInvalidateAll);
      s.off('booking:updated', scheduleInvalidateAll);
      s.off('whatsapp:lead', scheduleInvalidateAll);
      s.off('resavenue:booking', scheduleInvalidateAll);
      s.off('room:query', scheduleInvalidateAll);
      s.off('room:query-updated', scheduleInvalidateAll);
      s.off('food:order', scheduleInvalidateAll);
      s.disconnect();
    };
  }, [user?.id, scheduleInvalidateAll]);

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
      setUser(null);
    }
  }, []);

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
