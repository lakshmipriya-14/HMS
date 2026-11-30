import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthUserDto, LoginRequestDto } from '@multispeciality-hms/contracts';
import { mobileApiClient, setMobileUnauthorizedHandler } from '../services/api';
import { clearPendingLogout, isLogoutPending, markPendingLogout } from '@multispeciality-hms/api-client';

interface AuthContextType {
  user: AuthUserDto | null;
  isLoading: boolean;
  login: (dto: LoginRequestDto) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<AuthUserDto>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setMobileUnauthorizedHandler(() => {
      queryClient.clear();
      setUser(null);
    });
    const restore = async () => {
      try {
        if (isLogoutPending()) {
          await mobileApiClient.auth.logout();
          clearPendingLogout();
          queryClient.clear();
          return;
        }
        const session = await mobileApiClient.auth.restore();
        if (mounted) setUser(session.user);
      } catch {
        if (mounted) {
          queryClient.clear();
          setUser(null);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    void restore();
    return () => { mounted = false; setMobileUnauthorizedHandler(undefined); };
  }, [queryClient]);

  const login = async (dto: LoginRequestDto) => {
    if (isLogoutPending()) await mobileApiClient.auth.logout();
    queryClient.clear();
    const response = await mobileApiClient.auth.login(dto);
    if (!response.data) throw new Error('No session returned.');
    clearPendingLogout();
    setUser(response.data.user);
  };
  const logout = async () => {
    markPendingLogout();
    try {
      await mobileApiClient.auth.logout();
      clearPendingLogout();
    } finally {
      queryClient.clear();
      setUser(null);
    }
  };
  const updateUser = (patch: Partial<AuthUserDto>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  };
  return <AuthContext.Provider value={{ user, isLoading, login, logout, updateUser }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider.');
  return context;
}

