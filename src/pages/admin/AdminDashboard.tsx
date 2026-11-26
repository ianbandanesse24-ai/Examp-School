import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarClock,
  FolderKanban,
  LayoutDashboard,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { AppShell, type NavItem } from '../../components/AppShell';
import { supabase } from '../../lib/supabase';
import { UsersManager } from './UsersManager';
import { AcademicsManager } from './AcademicsManager';
import { QuestionBankManager } from '../guru/QuestionBankManager';
import { ExamsManager } from './ExamsManager';
import { RealtimeMonitor } from './RealtimeMonitor';
import { ResultsAnalysis } from './ResultsAnalysis';
import { LogsAndSettings } from './LogsAndSettings';

const ADMIN_NAV: NavItem[] = [
  { id: 'ringkasan', label: 'Ringkasan', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'pengguna', label: 'Pengguna', icon: <Users className="h-4 w-4" /> },
  { id: 'akademik', label: 'Kelas & Mapel', icon: <BookOpen className="h-4 w-4" /> },
  { id: 'bank_soal', label: 'Semua Bank Soal', icon: <FolderKanban className="h-4 w-4" /> },
  { id: 'jadwal', label: 'Jadwal Ujian', icon: <CalendarClock className="h-4 w-4" /> },
  { id: 'pantau', label: 'Pantau Realtime', icon: <Activity className="h-4 w-4" /> },
  { id: 'hasil', label: 'Hasil & Analisis', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'log_setting', label: 'Log & Pengaturan', icon: <ShieldAlert className="h-4 w-4" /> },
];

export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState('ringkasan');
  const [counts, setCounts] = useState({
    siswa: 0,
    guru: 0,
    ujian: 0,
    sesiAktif: 0,
    terkunci: 0,
  });

  const loadSummary = useCallback(async () => {
    if (!supabase) return;
    const [
      { count: siswa },
      { count: guru },
      { count: ujian },
      { count: sesiAktif },
      { count: terkunci },
    ] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'siswa'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'guru'),
      supabase.from('ujian').select('id', { count: 'exact', head: true }),
      supabase
        .from('sesi_ujian')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'berlangsung'),
      supabase
        .from('sesi_ujian')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'terkunci'),
    ]);
    setCounts({
      siswa: siswa || 0,
      guru: guru || 0,
      ujian: ujian || 0,
      sesiAktif: sesiAktif || 0,
      terkunci: terkunci || 0,
    });
  }, []);

  useEffect(() => {
    if (activeTab === 'ringkasan') {
      void loadSummary();
    }
  }, [activeTab, loadSummary]);

  const activeTitle =
    ADMIN_NAV.find((n) => n.id === activeTab)?.label || 'Dashboard Administrator';

  return (
    <AppShell
      navItems={ADMIN_NAV}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      title={activeTitle}
    >
      {activeTab === 'ringkasan' && (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Ringkasan Sistem UjianAman
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Gambaran umum peserta, pengajar, jadwal ujian, dan sesi yang sedang berlangsung.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Total Siswa</p>
              <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums">{counts.siswa}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Total Guru</p>
              <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums">{counts.guru}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Jadwal Ujian</p>
              <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums">{counts.ujian}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Sedang Ujian</p>
              <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                {counts.sesiAktif}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500">Peserta Terkunci</p>
              <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-red-600 dark:text-red-400">
                {counts.terkunci}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setActiveTab('pantau')}
              className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900"
            >
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                Buka Pantau Realtime
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Lihat siswa online, pelanggaran, dan buka kunci peserta.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('jadwal')}
              className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900"
            >
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                Kelola Jadwal Ujian
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Atur jam pelaksanaan, durasi, kelas peserta, dan pilihan soal.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('hasil')}
              className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900"
            >
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                Ekspor Nilai & Analisis
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Unduh rekap Excel/PDF dan tinjau indeks kesukaran butir soal.
              </p>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'pengguna' && <UsersManager />}
      {activeTab === 'akademik' && <AcademicsManager />}
      {activeTab === 'bank_soal' && <QuestionBankManager isAdminMode={true} />}
      {activeTab === 'jadwal' && <ExamsManager />}
      {activeTab === 'pantau' && <RealtimeMonitor />}
      {activeTab === 'hasil' && <ResultsAnalysis />}
      {activeTab === 'log_setting' && <LogsAndSettings />}
    </AppShell>
  );
};
