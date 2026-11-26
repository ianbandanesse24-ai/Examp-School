import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { AppShell, type NavItem } from '../../components/AppShell';
import { fetchServerNow, supabase } from '../../lib/supabase';
import { startOrResumeExam } from '../../lib/examApi';
import { useAuth } from '../../contexts/AuthContext';
import type { SesiUjian, Ujian } from '../../types/database';
import { ExamRoom } from './ExamRoom';

interface ExamItem extends Ujian {
  sesi?: SesiUjian | null;
}

const SISWA_NAV: NavItem[] = [
  { id: 'daftar_ujian', label: 'Daftar Ujian', icon: <ClipboardList className="h-4 w-4" /> },
];

export const SiswaDashboard: React.FC = () => {
  const { profile } = useAuth();
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());

  // Pre-exam modal
  const [confirmExam, setConfirmExam] = useState<ExamItem | null>(null);
  const [starting, setStarting] = useState(false);

  // Active exam room state
  const [activeSession, setActiveSession] = useState<{
    sesiId: string;
    ujian: ExamItem;
    totalSoal: number;
    sisaDetik: number;
    batasPelanggaran: number;
    wajibKamera: boolean;
  } | null>(null);

  const timerRef = useRef<number | null>(null);

  const loadExams = useCallback(async () => {
    if (!supabase || !profile) return;
    setLoading(true);
    setError('');
    try {
      const serverNow = await fetchServerNow();
      setServerOffsetMs(serverNow.getTime() - Date.now());
      setNowMs(serverNow.getTime());

      const [{ data: uData, error: uErr }, { data: sData }] = await Promise.all([
        supabase
          .from('ujian')
          .select('*, mata_pelajaran:mapel_id(*)')
          .order('mulai', { ascending: true }),
        supabase.from('sesi_ujian').select('*').eq('siswa_id', profile.id),
      ]);
      if (uErr) throw uErr;

      const sesiMap = new Map<string, SesiUjian>();
      ((sData as SesiUjian[]) || []).forEach((s) => sesiMap.set(s.ujian_id, s));

      const merged: ExamItem[] = ((uData as Ujian[]) || []).map((u) => ({
        ...u,
        sesi: sesiMap.get(u.id) || null,
      }));
      setExams(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar ujian.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  useEffect(() => {
    timerRef.current = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [serverOffsetMs]);

  const handleStartExam = async () => {
    if (!confirmExam) return;
    setStarting(true);
    setError('');
    try {
      // Minta layar penuh di desktop saat user melakukan klik interaksi langsung
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      if (!coarse && window.innerWidth >= 900 && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => undefined);
      }

      const res = await startOrResumeExam(confirmExam.id);
      if (res.status === 'selesai' || res.status === 'diskualifikasi') {
        setConfirmExam(null);
        await loadExams();
        return;
      }

      setActiveSession({
        sesiId: res.sesi_id,
        ujian: confirmExam,
        totalSoal: res.total_soal,
        sisaDetik: res.sisa_detik,
        batasPelanggaran: res.batas_pelanggaran || confirmExam.batas_pelanggaran,
        wajibKamera: Boolean(res.wajib_kamera ?? confirmExam.wajib_kamera),
      });
      setConfirmExam(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulai ujian.');
    } finally {
      setStarting(false);
    }
  };

  if (activeSession) {
    return (
      <ExamRoom
        sesiId={activeSession.sesiId}
        ujian={activeSession.ujian}
        initialTotalSoal={activeSession.totalSoal}
        initialSisaDetik={activeSession.sisaDetik}
        batasPelanggaran={activeSession.batasPelanggaran}
        wajibKamera={activeSession.wajibKamera}
        onExitToDashboard={() => {
          setActiveSession(null);
          void loadExams();
        }}
      />
    );
  }

  return (
    <AppShell
      navItems={SISWA_NAV}
      activeTab="daftar_ujian"
      onSelectTab={() => undefined}
      title="Ujian Saya"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Jadwal Ujian Kelas {profile?.kelas?.nama || '-'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Tombol mulai aktif secara otomatis mengikuti jam server, bukan jam perangkat.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
            <span className="text-slate-500">Waktu Server: </span>
            <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
              {new Date(nowMs).toLocaleTimeString('id-ID')}
            </span>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        {!profile?.kelas_id && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            Akun Anda belum dimasukkan ke dalam kelas mana pun. Silakan hubungi administrator sekolah.
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : exams.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            Belum ada ujian yang dijadwalkan untuk kelas Anda.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {exams.map((u) => {
              const startMs = new Date(u.mulai).getTime();
              const endMs = new Date(u.selesai).getTime();
              const sesi = u.sesi;

              let statusLabel = 'Sedang Berlangsung';
              let statusColor = 'text-blue-700 dark:text-blue-400';
              let canStart = false;

              if (sesi?.status === 'selesai') {
                statusLabel = 'Selesai';
                statusColor = 'text-emerald-700 dark:text-emerald-400';
              } else if (sesi?.status === 'diskualifikasi') {
                statusLabel = 'Diskualifikasi';
                statusColor = 'text-red-600 dark:text-red-400';
              } else if (sesi?.status === 'terkunci') {
                statusLabel = 'Terkunci (Menunggu Izin Admin)';
                statusColor = 'text-red-600 dark:text-red-400';
                canStart = true; // Bisa masuk untuk menunggu layar buka kunci realtime
              } else if (sesi?.status === 'berlangsung') {
                statusLabel = 'Sedang Dikerjakan';
                statusColor = 'text-blue-700 dark:text-blue-400';
                canStart = true;
              } else if (nowMs < startMs) {
                statusLabel = 'Belum Mulai';
                statusColor = 'text-slate-500 dark:text-slate-400';
              } else if (nowMs > endMs) {
                statusLabel = 'Waktu Berakhir';
                statusColor = 'text-slate-500 dark:text-slate-400';
              } else {
                statusLabel = 'Sedang Berlangsung';
                statusColor = 'text-blue-700 dark:text-blue-400';
                canStart = true;
              }

              return (
                <div
                  key={u.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        {u.mata_pelajaran?.nama} · <span className="tabular-nums">{u.durasi_menit}</span> Menit
                      </span>
                      <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                    </div>

                    <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                      {u.judul}
                    </h3>

                    <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      <p>Mulai: {new Date(u.mulai).toLocaleString('id-ID')}</p>
                      <p>Selesai: {new Date(u.selesai).toLocaleString('id-ID')}</p>
                    </div>
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                    {sesi?.status === 'selesai' ? (
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" /> Ujian Telah Selesai
                        </span>
                        {u.tampilkan_hasil && sesi.nilai !== null ? (
                          <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                            Nilai: {sesi.nilai}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">Nilai disembunyikan admin</span>
                        )}
                      </div>
                    ) : sesi?.status === 'diskualifikasi' ? (
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600">
                        <ShieldAlert className="h-4 w-4" /> Anda didiskualifikasi pada ujian ini.
                      </p>
                    ) : (
                      <button
                        type="button"
                        disabled={!canStart}
                        onClick={() => setConfirmExam(u)}
                        className="inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                      >
                        {sesi?.status === 'terkunci' ? (
                          <>
                            <Lock className="h-4 w-4" /> Buka Status Terkunci
                          </>
                        ) : canStart ? (
                          <>
                            <Play className="h-4 w-4" />{' '}
                            {sesi?.status === 'berlangsung' ? 'Lanjutkan Ujian' : 'Mulai Ujian'}
                          </>
                        ) : (
                          <>
                            <Clock className="h-4 w-4" /> {statusLabel}
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Konfirmasi Peraturan Anti-Nyontek */}
      {confirmExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Tata Tertib & Keamanan Ujian
              </h3>
            </div>

            <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
              {confirmExam.judul} ({confirmExam.durasi_menit} menit)
            </p>

            <ul className="mt-4 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <li>1. Pada laptop/komputer, ujian wajib berjalan dalam mode layar penuh (Fullscreen).</li>
              <li>2. Dilarang berpindah tab, membuka aplikasi lain, mengecilkan layar (split-screen), atau menyalin/menempel soal.</li>
              <li>
                3. Setiap pelanggaran dicatat otomatis ke server. Mencapai{' '}
                <strong>{confirmExam.batas_pelanggaran}x pelanggaran</strong> akan mengunci ujian secara otomatis hingga dibuka oleh pengawas.
              </li>
              <li>4. Jawaban tersimpan otomatis dan disinkronkan ulang bila koneksi terputus sementara.</li>
            </ul>

            {confirmExam.wajib_kamera && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                <Camera className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Ujian ini mengaktifkan pengawasan foto kamera depan berkala. Browser akan meminta izin akses kamera Anda.
                </span>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmExam(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={starting}
                onClick={() => void handleStartExam()}
                className="min-h-[44px] rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {starting ? 'Menyiapkan Soal...' : 'Saya Setuju & Mulai'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
