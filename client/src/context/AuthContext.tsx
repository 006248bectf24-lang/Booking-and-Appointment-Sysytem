import React, { createContext, useContext, useEffect, useState } from 'react';
import { detectBrowserTimezone } from '../data/timezones';
import { api } from '../services/api';

export type UserRole = 'CUSTOMER' | 'PROVIDER' | 'ADMIN';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  timezone: string;
  avatarUrl?: string;
}

export interface ProviderProfileSummary {
  _id: string;
  displayName: string;
  category: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  timezone: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  providerProfile: ProviderProfileSummary | null;
  token: string | null;
  timezone: string;
  loading: boolean;
  setTimezone: (tz: string) => void;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: Record<string, unknown>) => Promise<AuthUser>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('appointflow_token'));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [providerProfile, setProviderProfile] = useState<ProviderProfileSummary | null>(null);
  const [timezone, setTimezoneState] = useState<string>(
    () => localStorage.getItem('appointflow_tz') || detectBrowserTimezone(),
  );
  const [loading, setLoading] = useState<boolean>(Boolean(token));

  const setTimezone = (tz: string) => {
    setTimezoneState(tz);
    localStorage.setItem('appointflow_tz', tz);
  };

  const refreshMe = async () => {
    if (!localStorage.getItem('appointflow_token')) {
      setUser(null);
      setProviderProfile(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      setProviderProfile(data.providerProfile || null);
      if (data.user?.timezone && !localStorage.getItem('appointflow_tz')) {
        setTimezone(data.user.timezone);
      }
    } catch {
      localStorage.removeItem('appointflow_token');
      setToken(null);
      setUser(null);
      setProviderProfile(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('appointflow_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setProviderProfile(data.providerProfile || null);
    if (data.user?.timezone) {
      setTimezone(data.user.timezone);
    }
    return data.user as AuthUser;
  };

  const register = async (payload: Record<string, unknown>) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('appointflow_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setProviderProfile(data.providerProfile || null);
    if (data.user?.timezone) {
      setTimezone(data.user.timezone);
    }
    return data.user as AuthUser;
  };

  const logout = () => {
    localStorage.removeItem('appointflow_token');
    setToken(null);
    setUser(null);
    setProviderProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        providerProfile,
        token,
        timezone,
        loading,
        setTimezone,
        login,
        register,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
