import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  ClockPlus,
  FlagOff,
  LockOpen,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { adminSessionAction } from '../../lib/examApi';
import type { SesiUjian, Ujian } from '../../types/database';

interface SessionRow extends SesiUjian {
  answered_count: number;
  violation_count: number;
}

export const RealtimeMonitor: React.FC = () => {
  const [exams, setExams] = useState<Ujian[]>([]);
  const [selectedUjianId, setSelectedUjianId] = useState<string>('all');
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const loadSessions = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      const { data: uData } = await supabase
        .from('ujian')
        .select('id, judul, batas_pelanggaran')
        .order('mulai', { ascending: false });
      setExams((uData as Ujian[]) || []);

      let query = supabase
        .from('sesi_ujian')
        .select(
          `
          *,
          siswa:siswa_id(id, username, nama_lengkap, kelas:kelas_id(nama)),
          ujian:ujian_id(id, judul, batas_pelanggaran)
        `
        )
        .order('mulai_at', { ascending: false });

      if (selectedUjianId !== 'all') {
        query = query.eq('ujian_id', selectedUjianId);
      }

      const { data: sData } = await query;
      const raw = (sData as unknown as SesiUjian[]) || [];

      if (raw.length === 0) {
        setSessions([]);
        return;
      }

      const sesiIds = raw.map((s) => s.id);
      const [{ data: jCounts }, { data: vCounts }] = await Promise.all([
        supabase.from('jawaban').select('sesi_id').in('sesi_id', sesiIds),
        supabase
          .from('violations')
          .select('sesi_id, jenis')
          .in('sesi_id', sesiIds)
          .neq('jenis', 'foto_kamera'),
      ]);

      const ansMap = new Map<string, number>();
      (jCounts || []).forEach((j: { sesi_id: string }) => {
        ansMap.set(j.sesi_id, (ansMap.get(j.sesi_id) || 0) + 1);
      });

      const vioMap = new Map<string, number>();
      (vCounts || []).forEach((v: { sesi_id: string }) => {
        vioMap.set(v.sesi_id, (vioMap.get(v.sesi_id) || 0) + 1);
      });

      setSessions(
        raw.map((s) => ({
          ...s,
          answered_count: ansMap.get(s.id) || 0,
          violation_count: vioMap.get(s.id) || 0,
        }))
      );
    } finally {
      setLoading(false);
    }
  }, [selectedUjianId]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  // Langganan Supabase Realtime untuk sesi_ujian, violations, dan Presence online/offline
  useEffect(() => {
    if (!supabase) return;

    const dbChannel = supabase
      .channel('admin_realtime_monitor')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sesi_ujian' },
        () => {
          void loadSessions();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'violations' },
        () => {
          void loadSessions();
        }
      )
      .subscribe();

    const presenceChannel = supabase.channel('exam_online_presence');
    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState<{ user_id: string }>();
        const activeIds = new Set<string>();
        Object.values(state).forEach((entries) => {
          entries.forEach((e) => {
            if (e.user_id) activeIds.add(e.user_id);
          });
        });
        setOnlineUserIds(activeIds);
      })
      .subscribe();

    return () => {
      void supabase?.removeChannel(dbChannel);
      void supabase?.removeChannel(presenceChannel);
    };
  }, [loadSessions]);

  const handleAction = async (
    sesiId: string,
    action: 'unlock' | 'add_time' | 'force_finish' | 'disqualify' | 'reset_attempt' | 'reset_login',
    extraMinutes = 0
  ) => {
    setBusyId(sesiId);
    setNotice('');
    try {
      await adminSessionAction(sesiId, action, extraMinutes);
      setNotice(`Aksi pengawasan berhasil dijalankan.`);
      await loadSessions();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal menjalankan aksi.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Pantau Ujian Realtime
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Pantau progres pengerjaan, pelanggaran, status koneksi, serta kontrol sesi peserta secara langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedUjianId}
            onChange={(e) => setSelectedUjianId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <option value="all">Semua Ujian</option>
            {exams.map((u) => (
              <option key={u.id} value={u.id}>
                {u.judul}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadSessions()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className="h-4 w-4" /> Segarkan
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          {notice}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Peserta</th>
              <th className="px-4 py-3">Ujian</th>
              <th className="px-4 py-3">Koneksi</th>
              <th className="px-4 py-3">Progres</th>
              <th className="px-4 py-3">Pelanggaran</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Aksi Pengawas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Memuat sesi ujian...
                </td>
              </tr>
            ) : sessions.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Belum ada peserta yang memulai ujian.
                </td>
              </tr>
            ) : (
              sessions.map((s) => {
                const totalSoal = Array.isArray(s.urutan_soal) ? s.urutan_soal.length : 0;
                const isOnline = onlineUserIds.has(s.siswa_id);
                const batas = s.ujian?.batas_pelanggaran || 3;

                return (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {s.siswa?.nama_lengkap}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        @{s.siswa?.username} · {s.siswa?.kelas?.nama || '-'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                      {s.ujian?.judul}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {isOnline ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Online
                        </span>
                      ) : (
                        <span className="text-slate-400">Offline</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {s.answered_count}/{totalSoal} soal
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-bold tabular-nums">
                      <span
                        className={
                          s.violation_count >= batas
                            ? 'text-red-600 dark:text-red-400'
                            : s.violation_count > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {s.violation_count}/{batas}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold capitalize">
                      {s.status === 'terkunci' && (
                        <span className="text-red-600 dark:text-red-400">Terkunci</span>
                      )}
                      {s.status === 'berlangsung' && (
                        <span className="text-blue-700 dark:text-blue-400">Berlangsung</span>
                      )}
                      {s.status === 'selesai' && (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Selesai ({s.nilai ?? 0})
                        </span>
                      )}
                      {s.status === 'diskualifikasi' && (
                        <span className="text-red-700 dark:text-red-400">Diskualifikasi</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {s.status === 'terkunci' && (
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => void handleAction(s.id, 'unlock')}
                            title="Buka Kunci Siswa"
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <LockOpen className="h-3.5 w-3.5" /> Buka Kunci
                          </button>
                        )}
                        {s.status === 'berlangsung' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => void handleAction(s.id, 'add_time', 10)}
                              title="Tambah waktu 10 menit"
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                            >
                              <ClockPlus className="h-3.5 w-3.5" /> +10m
                            </button>
                            <button
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => void handleAction(s.id, 'force_finish')}
                              title="Paksa Selesai & Nilai"
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-300 px-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                            >
                              <FlagOff className="h-3.5 w-3.5" /> Selesaikan
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleAction(s.id, 'reset_login')}
                          title="Reset Login Perangkat"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reset Login
                        </button>
                        {s.status !== 'diskualifikasi' && (
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => void handleAction(s.id, 'disqualify')}
                            title="Diskualifikasi Peserta"
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
                          >
                            <Ban className="h-3.5 w-3.5" /> Diskualifikasi
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleAction(s.id, 'reset_attempt')}
                          title="Reset Percobaan (Izinkan Ujian Ulang)"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                        >
                          Reset Ujian
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
