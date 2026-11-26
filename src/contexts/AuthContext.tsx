import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase, usernameToInternalEmail } from '../lib/supabase';
import type { PengaturanSistem, Profile } from '../types/database';

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  profile: Profile | null;
  settings: PengaturanSistem;
  sessionNotice: string;
  clearSessionNotice: () => void;
  loginWithUsername: (username: string, password: string) => Promise<void>;
  logout: (notice?: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
}

const defaultSettings: PengaturanSistem = {
  id: 1,
  nama_sekolah: 'UjianAman',
  logo_url: null,
  ambang_batas_pelanggaran: 3,
  wajib_kamera_opsional: false,
  updated_at: '',
};

const AuthContext = createContext<AuthContextValue | null>(null);

const SESSION_TOKEN_STORAGE_KEY = 'ujianaman_local_session_token';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<PengaturanSistem>(defaultSettings);
  const [sessionNotice, setSessionNotice] = useState('');
  const localTokenRef = useRef<string | null>(
    typeof window !== 'undefined' ? sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY) : null
  );

  const refreshSettings = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from('pengaturan_sistem').select('*').eq('id', 1).maybeSingle();
    if (data) {
      setSettings(data as PengaturanSistem);
    }
  }, []);

  const logout = useCallback(async (notice?: string) => {
    localTokenRef.current = null;
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
    setProfile(null);
    if (notice) setSessionNotice(notice);
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
  }, []);

  const loadUserProfile = useCallback(
    async (userId: string, claimNewToken = false) => {
      if (!supabase) return;

      if (claimNewToken) {
        const token = crypto.randomUUID();
        localTokenRef.current = token;
        sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
        await supabase.rpc('claim_single_session', { p_session_token: token });
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*, kelas:kelas_id(id, nama, tingkat, jurusan, created_at)')
        .eq('id', userId)
        .single();

      if (error || !data) {
        await logout('Profil akun tidak ditemukan. Hubungi administrator sekolah.');
        return;
      }

      const loaded = data as Profile;
      if (!loaded.aktif) {
        await logout('Akun Anda sedang dinonaktifkan oleh administrator.');
        return;
      }

      // Validasi single-device untuk siswa (dan sesi aktif)
      if (!claimNewToken && localTokenRef.current && loaded.session_token) {
        if (loaded.session_token !== localTokenRef.current) {
          await logout('Sesi Anda telah berakhir karena akun ini masuk dari perangkat lain.');
          return;
        }
      } else if (!localTokenRef.current && loaded.session_token) {
        // Tab baru di browser yang sama: klaim token baru agar hanya 1 perangkat aktif
        const token = crypto.randomUUID();
        localTokenRef.current = token;
        sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
        await supabase.rpc('claim_single_session', { p_session_token: token });
        loaded.session_token = token;
      }

      setProfile(loaded);
    },
    [logout]
  );

  const refreshProfile = useCallback(async () => {
    if (!supabase) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await loadUserProfile(user.id, false);
    }
  }, [loadUserProfile]);

  useEffect(() => {
    void refreshSettings();
    if (!supabase) {
      setLoading(false);
      return;
    }

    const client = supabase;
    let mounted = true;

    const init = async () => {
      try {
        const { data: { session } } = await client.auth.getSession();
        if (session?.user && mounted) {
          await loadUserProfile(session.user.id, false);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void init();

    const { data: authSub } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
      } else if (event === 'SIGNED_IN' && session?.user) {
        void loadUserProfile(session.user.id, false);
      }
    });

    return () => {
      mounted = false;
      authSub.subscription.unsubscribe();
    };
  }, [loadUserProfile, refreshSettings]);

  // Realtime listener untuk mendeteksi login dari perangkat lain atau penonaktifan akun
  useEffect(() => {
    if (!supabase || !profile?.id) return;

    const channel = supabase
      .channel(`profile_guard_${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${profile.id}`,
        },
        (payload) => {
          const updated = payload.new as Profile;
          if (!updated.aktif) {
            void logout('Akun Anda telah dinonaktifkan oleh administrator.');
            return;
          }
          if (
            updated.role === 'siswa' &&
            localTokenRef.current &&
            updated.session_token &&
            updated.session_token !== localTokenRef.current
          ) {
            void logout('Sesi Anda telah berakhir karena akun ini masuk dari perangkat lain.');
          } else if (
            updated.role === 'siswa' &&
            updated.session_token === null &&
            localTokenRef.current
          ) {
            void logout('Login Anda telah direset oleh administrator. Silakan masuk kembali.');
          }
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [profile?.id, logout]);

  const loginWithUsername = async (username: string, password: string) => {
    if (!supabase) {
      throw new Error('Konfigurasi Supabase belum diisi pada environment aplikasi.');
    }
    setSessionNotice('');
    const internalEmail = usernameToInternalEmail(username);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: internalEmail,
      password,
    });
    if (error || !data.user) {
      throw new Error('Username atau password salah, atau akun belum terdaftar.');
    }
    await loadUserProfile(data.user.id, true);
  };

  return (
    <AuthContext.Provider
      value={{
        configured: isSupabaseConfigured,
        loading,
        profile,
        settings,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(''),
        loginWithUsername,
        logout,
        refreshProfile,
        refreshSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
