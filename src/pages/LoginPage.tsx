import React, { useState } from 'react';
import { BookOpen, Eye, EyeOff, Lock, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../hooks/useTheme';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { SetupGuideModal } from '../components/SetupGuideModal';

export const LoginPage: React.FC = () => {
  const { configured, settings, sessionNotice, clearSessionNotice, loginWithUsername } = useAuth();
  const { dark, toggleTheme } = useTheme();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showSetup, setShowSetup] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    clearSessionNotice();

    if (!username.trim() || !password) {
      setError('Masukkan username dan password Anda.');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithUsername(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          {settings.logo_url ? (
            <img
              src={settings.logo_url}
              alt={settings.nama_sekolah}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
          )}
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            UjianAman
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setShowSetup(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 shrink-0"
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>Panduan Setup</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 shrink-0"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:items-stretch lg:py-10">
        {/* Panel Visual Editorial (Desktop) */}
        <div className="relative hidden overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 lg:col-span-6 lg:block dark:border-slate-800">
          {!imgFailed ? (
            <img
              src="/src/assets/images/ujianaman_login_panel_1795706529820.jpg"
              alt="Suasana ruang ujian modern yang tenang dan fokus"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full min-h-[520px] flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-10 text-white">
              <ShieldCheck className="h-16 w-16 text-blue-400" />
              <p className="mt-4 font-display text-2xl font-bold">UjianAman</p>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-8 text-white">
            <p className="text-xs font-medium text-blue-200">
              {settings.nama_sekolah} · Sistem Evaluasi Daring
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold leading-snug text-balance">
              Evaluasi akademik yang jujur, stabil, dan dapat diakses dari laptop maupun ponsel.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
              Pengacakan soal per peserta, pengawasan realtime, serta penyimpanan otomatis saat jaringan tidak stabil.
            </p>
          </div>
        </div>

        {/* Panel Form Login */}
        <div className="flex flex-col justify-center rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="max-w-md w-full mx-auto">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {settings.nama_sekolah} · Portal Masuk Resmi
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white text-balance">
              Masuk ke Akun UjianAman
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Gunakan username dan password yang diberikan oleh administrator sekolah.
            </p>

            {!configured && (
              <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200">
                <p className="font-semibold">Konfigurasi Supabase Diperlukan</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Variabel <code className="font-mono">VITE_SUPABASE_URL</code> dan{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> belum diatur pada environment.
                  Klik <strong>Panduan Setup</strong> di kanan atas untuk langkah konfigurasi skema database dan akun admin pertama.
                </p>
              </div>
            )}

            {sessionNotice && (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                {sessionNotice}
              </div>
            )}

            {error && (
              <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="username"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Username
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: siswa01 atau guru.matematika"
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password Anda"
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-10 pr-12 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-1.5 top-1/2 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !configured}
                className="w-full min-h-[48px] rounded-xl bg-blue-700 px-5 py-3 text-base font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Memeriksa Akun...' : 'Masuk'}
              </button>
            </form>

            <p className="mt-6 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Pendaftaran mandiri dinonaktifkan. Satu akun siswa hanya dapat aktif pada satu perangkat dalam waktu bersamaan.
            </p>
          </div>
        </div>
      </main>

      <SetupGuideModal open={showSetup} onClose={() => setShowSetup(false)} />
    </div>
  );
};
