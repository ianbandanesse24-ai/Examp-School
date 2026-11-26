import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Grid,
  Lock,
  Maximize2,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  fetchExamQuestion,
  recordExamViolation,
  saveExamAnswer,
  submitAndGradeExam,
} from '../../lib/examApi';
import { useAuth } from '../../contexts/AuthContext';
import { useAntiCheat } from '../../hooks/useAntiCheat';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { MathText } from '../../components/MathText';
import { OfflineIndicator } from '../../components/PWAInstallButton';
import type { ExamQuestionPayload, JawabanPayload, Ujian } from '../../types/database';

interface ExamRoomProps {
  sesiId: string;
  ujian: Ujian;
  initialTotalSoal: number;
  initialSisaDetik: number;
  batasPelanggaran: number;
  wajibKamera: boolean;
  onExitToDashboard: () => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;

export const ExamRoom: React.FC<ExamRoomProps> = ({
  sesiId,
  ujian,
  initialTotalSoal,
  initialSisaDetik,
  batasPelanggaran,
  wajibKamera,
  onExitToDashboard,
}) => {
  const { profile } = useAuth();
  const isOnline = useOnlineStatus();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [questionData, setQuestionData] = useState<ExamQuestionPayload | null>(null);
  const [loadingQuestion, setLoadingQuestion] = useState(true);
  const [sisaDetik, setSisaDetik] = useState(initialSisaDetik);

  // State jawaban lokal saat ini
  const [localAnswer, setLocalAnswer] = useState<JawabanPayload>({});
  const [localRagu, setLocalRagu] = useState(false);
  const [savingStatus, setSavingStatus] = useState<'tersimpan' | 'menyimpan' | 'offline'>('tersimpan');
  const [pendingQueueCount, setPendingQueueCount] = useState(0);

  // Status penguncian & penyelesaian
  const [locked, setLocked] = useState(false);
  const [disqualified, setDisqualified] = useState(false);
  const [finishedResult, setFinishedResult] = useState<{
    nilai: number | null;
    tampilkan_hasil: boolean;
  } | null>(null);

  // Peringatan anti-nyontek bertingkat
  const [warningModal, setWarningModal] = useState<{
    count: number;
    batas: number;
    detail: string;
  } | null>(null);

  const [showNavDrawer, setShowNavDrawer] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Kamera proctoring opsional
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const queueStorageKey = `ujianaman_offline_queue_${sesiId}`;

  const readOfflineQueue = useCallback((): Record<
    string,
    { soalId: string; jawaban: JawabanPayload; ragu: boolean }
  > => {
    try {
      const raw = localStorage.getItem(queueStorageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, [queueStorageKey]);

  const writeOfflineQueue = useCallback(
    (q: Record<string, { soalId: string; jawaban: JawabanPayload; ragu: boolean }>) => {
      try {
        localStorage.setItem(queueStorageKey, JSON.stringify(q));
        setPendingQueueCount(Object.keys(q).length);
      } catch {
        // Abaikan jika storage penuh
      }
    },
    [queueStorageKey]
  );

  const flushOfflineQueue = useCallback(async () => {
    const queue = readOfflineQueue();
    const keys = Object.keys(queue);
    if (keys.length === 0) return;

    const remaining = { ...queue };
    for (const soalId of keys) {
      try {
        const item = queue[soalId];
        await saveExamAnswer(sesiId, item.soalId, item.jawaban, item.ragu);
        delete remaining[soalId];
      } catch {
        break;
      }
    }
    writeOfflineQueue(remaining);
    if (Object.keys(remaining).length === 0) {
      setSavingStatus('tersimpan');
    }
  }, [readOfflineQueue, sesiId, writeOfflineQueue]);

  useEffect(() => {
    if (isOnline) {
      void flushOfflineQueue();
    }
  }, [isOnline, flushOfflineQueue]);

  const loadQuestion = useCallback(
    async (idx: number) => {
      setLoadingQuestion(true);
      try {
        const res = await fetchExamQuestion(sesiId, idx);
        if (res.locked) {
          setLocked(true);
          return;
        }
        if (res.finished) {
          const graded = await submitAndGradeExam(sesiId);
          setFinishedResult({
            nilai: graded.nilai,
            tampilkan_hasil: graded.tampilkan_hasil,
          });
          return;
        }
        setQuestionData(res);
        if (typeof res.sisa_detik === 'number') {
          setSisaDetik(res.sisa_detik);
        }

        // Cek apakah ada jawaban tertunda di offline queue untuk soal ini
        const q = readOfflineQueue();
        const soalId = res.soal?.id;
        if (soalId && q[soalId]) {
          setLocalAnswer(q[soalId].jawaban);
          setLocalRagu(q[soalId].ragu);
        } else {
          setLocalAnswer(res.jawaban_tersimpan || {});
          setLocalRagu(Boolean(res.ragu));
        }
      } finally {
        setLoadingQuestion(false);
      }
    },
    [sesiId, readOfflineQueue]
  );

  useEffect(() => {
    void loadQuestion(currentIndex);
  }, [currentIndex, loadQuestion]);

  // Hitung mundur timer & auto-submit saat habis
  const autoSubmittedRef = useRef(false);
  useEffect(() => {
    if (locked || disqualified || finishedResult) return;

    const id = window.setInterval(() => {
      setSisaDetik((prev) => {
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void (async () => {
              await flushOfflineQueue();
              const graded = await submitAndGradeExam(sesiId);
              setFinishedResult({
                nilai: graded.nilai,
                tampilkan_hasil: graded.tampilkan_hasil,
              });
            })();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [locked, disqualified, finishedResult, sesiId, flushOfflineQueue]);

  // Realtime listener untuk status sesi (Buka Kunci / Paksa Selesai / Diskualifikasi) & Presence online
  useEffect(() => {
    if (!supabase || !profile) return;

    const presence = supabase.channel('exam_online_presence', {
      config: { presence: { key: profile.id } },
    });
    presence.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await presence.track({ user_id: profile.id, sesi_id: sesiId });
      }
    });

    const sesiSub = supabase
      .channel(`sesi_guard_${sesiId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'sesi_ujian',
          filter: `id=eq.${sesiId}`,
        },
        (payload) => {
          const updated = payload.new as {
            status: string;
            tambahan_waktu_menit?: number;
          };
          if (updated.status === 'berlangsung' && locked) {
            setLocked(false);
            setWarningModal(null);
            void loadQuestion(currentIndex);
          } else if (updated.status === 'terkunci') {
            setLocked(true);
          } else if (updated.status === 'diskualifikasi') {
            setDisqualified(true);
          } else if (updated.status === 'selesai') {
            void submitAndGradeExam(sesiId).then((graded) => {
              setFinishedResult({
                nilai: graded.nilai,
                tampilkan_hasil: graded.tampilkan_hasil,
              });
            });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(presence);
      void supabase?.removeChannel(sesiSub);
    };
  }, [sesiId, profile, locked, currentIndex, loadQuestion]);

  // Kamera depan berkala opsional
  useEffect(() => {
    if (!wajibKamera || locked || finishedResult || disqualified) return;
    let active = true;

    const startCam = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: 320, height: 240 },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraReady(true);
      } catch {
        setCameraReady(false);
      }
    };
    void startCam();

    const snapInterval = window.setInterval(() => {
      if (!videoRef.current || !supabase || !profile || !streamRef.current) return;
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(videoRef.current, 0, 0, 320, 240);
      canvas.toBlob(
        async (blob) => {
          if (!blob || !supabase || !profile) return;
          const path = `${profile.id}/${sesiId}_${Date.now()}.jpg`;
          const { error } = await supabase.storage
            .from('proctoring-photos')
            .upload(path, blob, { contentType: 'image/jpeg' });
          if (!error) {
            await recordExamViolation(
              sesiId,
              'foto_kamera',
              'Snapshot kamera berkala',
              0,
              path
            ).catch(() => undefined);
          }
        },
        'image/jpeg',
        0.65
      );
    }, 60000);

    return () => {
      active = false;
      window.clearInterval(snapInterval);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [wajibKamera, locked, finishedResult, disqualified, sesiId, profile]);

  const handleViolation = useCallback(
    async (payload: { jenis: string; detail: string; durasiDetik?: number }) => {
      if (locked || finishedResult || disqualified) return;
      try {
        const res = await recordExamViolation(
          sesiId,
          payload.jenis,
          payload.detail,
          payload.durasiDetik || 0
        );
        if (res.status === 'terkunci') {
          setLocked(true);
          setWarningModal(null);
        } else {
          setWarningModal({
            count: res.violation_count,
            batas: res.batas_pelanggaran,
            detail: payload.detail,
          });
        }
      } catch {
        // Jika offline saat pelanggaran, tampilkan peringatan lokal
        setWarningModal({
          count: 1,
          batas: batasPelanggaran,
          detail: payload.detail,
        });
      }
    },
    [locked, finishedResult, disqualified, sesiId, batasPelanggaran]
  );

  const { isFullscreen, isDesktop, enterFullscreen } = useAntiCheat({
    active: !locked && !finishedResult && !disqualified,
    onViolation: handleViolation,
  });

  const persistAnswer = useCallback(
    async (nextAns: JawabanPayload, nextRagu: boolean) => {
      const soalId = questionData?.soal?.id;
      if (!soalId) return;

      setLocalAnswer(nextAns);
      setLocalRagu(nextRagu);

      // Update navigasi lokal segera untuk respons instan
      setQuestionData((prev) => {
        if (!prev?.navigasi) return prev;
        const hasVal =
          Boolean(nextAns.selected) ||
          (nextAns.selected_list?.length || 0) > 0 ||
          Boolean(nextAns.text?.trim());
        return {
          ...prev,
          navigasi: prev.navigasi.map((n) =>
            n.soal_id === soalId ? { ...n, terjawab: hasVal, ragu: nextRagu } : n
          ),
        };
      });

      if (!isOnline) {
        const q = readOfflineQueue();
        q[soalId] = { soalId, jawaban: nextAns, ragu: nextRagu };
        writeOfflineQueue(q);
        setSavingStatus('offline');
        return;
      }

      setSavingStatus('menyimpan');
      try {
        const res = await saveExamAnswer(sesiId, soalId, nextAns, nextRagu);
        if (res.status === 'terkunci') setLocked(true);
        if (typeof res.sisa_detik === 'number') setSisaDetik(res.sisa_detik);
        setSavingStatus('tersimpan');
      } catch {
        const q = readOfflineQueue();
        q[soalId] = { soalId, jawaban: nextAns, ragu: nextRagu };
        writeOfflineQueue(q);
        setSavingStatus('offline');
      }
    },
    [questionData?.soal?.id, isOnline, readOfflineQueue, writeOfflineQueue, sesiId]
  );

  const handleFinishExam = async () => {
    setSubmitting(true);
    try {
      await flushOfflineQueue();
      const graded = await submitAndGradeExam(sesiId);
      localStorage.removeItem(queueStorageKey);
      setConfirmSubmit(false);
      setFinishedResult({
        nilai: graded.nilai,
        tampilkan_hasil: graded.tampilkan_hasil,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formattedTimer = useMemo(() => {
    const h = Math.floor(sisaDetik / 3600);
    const m = Math.floor((sisaDetik % 3600) / 60);
    const s = sisaDetik % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }, [sisaDetik]);

  // Layar Selesai
  if (finishedResult) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Ujian Selesai Dikumpulkan
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Jawaban Anda pada ujian <strong>{ujian.judul}</strong> telah diterima dan dinilai oleh server.
          </p>

          {finishedResult.tampilkan_hasil && finishedResult.nilai !== null ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-xs font-medium text-slate-500">Nilai Anda</p>
              <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                {finishedResult.nilai}
              </p>
            </div>
          ) : (
            <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950">
              Hasil nilai akan diumumkan oleh guru/administrator.
            </p>
          )}

          <button
            type="button"
            onClick={onExitToDashboard}
            className="mt-6 w-full min-h-[48px] rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Kembali ke Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Layar Diskualifikasi
  if (disqualified) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-8 text-center dark:border-red-900 dark:bg-slate-900">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
          <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Sesi Didiskualifikasi
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Sesi ujian Anda telah dihentikan oleh pengawas ujian.
          </p>
          <button
            type="button"
            onClick={onExitToDashboard}
            className="mt-6 w-full min-h-[48px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white dark:bg-slate-800"
          >
            Kembali ke Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Layar Terkunci Otomatis (Menunggu Persetujuan Admin via Realtime)
  if (locked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-8 text-center dark:border-red-900 dark:bg-slate-900">
          <Lock className="mx-auto h-12 w-12 text-red-600" />
          <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Ujian Terkunci Otomatis
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Anda telah mencapai batas maksimal pelanggaran ({batasPelanggaran}x). Halaman ini akan terbuka kembali secara otomatis setelah disetujui oleh pengawas/admin.
          </p>
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950">
            Menunggu pembukaan kunci dari pengawas...
          </div>
          <button
            type="button"
            onClick={onExitToDashboard}
            className="mt-5 w-full min-h-[44px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
          >
            Kembali ke Daftar Ujian
          </button>
        </div>
      </div>
    );
  }

  const soal = questionData?.soal;
  const navigasi = questionData?.navigasi || [];
  const totalSoal = questionData?.total_soal || initialTotalSoal;

  return (
    <div className="exam-protected relative min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Watermark samar anti-screenshot berisi identitas siswa */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20 overflow-hidden opacity-[0.045] dark:opacity-[0.06]"
      >
        <div className="grid h-full w-full -rotate-12 scale-125 grid-cols-3 gap-12 p-6 select-none">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-center text-center font-mono text-sm font-bold">
              {profile?.nama_lengkap} · @{profile?.username}
            </div>
          ))}
        </div>
      </div>

      {/* Header Ujian Kompak (<=15% mobile height) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
              {ujian.judul}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Soal <span className="font-mono font-bold tabular-nums">{currentIndex + 1}</span> /{' '}
              <span className="font-mono tabular-nums">{totalSoal}</span> ·{' '}
              {savingStatus === 'menyimpan'
                ? 'Menyimpan...'
                : savingStatus === 'offline'
                ? 'Tersimpan Lokal'
                : 'Tersimpan'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {wajibKamera && (
              <span
                title={cameraReady ? 'Kamera pengawas aktif' : 'Kamera tidak aktif'}
                className={`hidden sm:inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ${
                  cameraReady ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'
                }`}
              >
                <Camera className="h-4 w-4" />
              </span>
            )}
            <div
              className={`rounded-xl border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
                sisaDetik <= 300
                  ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                  : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white'
              }`}
            >
              {formattedTimer}
            </div>
            <button
              type="button"
              onClick={() => setShowNavDrawer(true)}
              aria-label="Navigasi Nomor Soal"
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Grid className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Banner wajib layar penuh di desktop */}
      {isDesktop && !isFullscreen && (
        <div className="relative z-30 border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/80 dark:text-amber-100">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <span>Mode layar penuh (Fullscreen) wajib diaktifkan pada perangkat laptop/komputer.</span>
            <button
              type="button"
              onClick={() => void enterFullscreen()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 font-semibold text-white hover:bg-amber-700 shrink-0"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Aktifkan Layar Penuh
            </button>
          </div>
        </div>
      )}

      {/* Video preview tersembunyi untuk capture kamera berkala */}
      {wajibKamera && (
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="pointer-events-none fixed bottom-2 right-2 z-10 h-16 w-20 rounded-lg border border-slate-300 object-cover opacity-80"
        />
      )}

      {/* Konten Utama */}
      <main className="relative z-10 mx-auto grid max-w-5xl grid-cols-1 gap-6 p-4 pb-24 lg:grid-cols-12 lg:py-6">
        {/* Panel Soal (1 Soal per Layar) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          {loadingQuestion || !soal ? (
            <div className="space-y-4 py-8">
              <div className="h-5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-24 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-12 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Nomor <strong className="font-mono text-slate-900 dark:text-white">{currentIndex + 1}</strong> · Bobot{' '}
                  <span className="font-mono tabular-nums">{soal.bobot}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void persistAnswer(localAnswer, !localRagu)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                    localRagu
                      ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" /> Ragu-ragu
                </button>
              </div>

              <div className="text-base leading-relaxed text-slate-900 sm:text-lg dark:text-slate-100">
                <MathText text={soal.teks} />
              </div>

              {soal.gambar_url && (
                <img
                  src={soal.gambar_url}
                  alt="Ilustrasi pertanyaan"
                  referrerPolicy="no-referrer"
                  className="max-h-72 rounded-xl border border-slate-200 object-contain dark:border-slate-800"
                />
              )}

              {/* Area Jawaban sesuai Tipe Soal */}
              {(soal.tipe === 'pg' || soal.tipe === 'benar_salah') && soal.pilihan && (
                <div className="space-y-3">
                  {soal.pilihan.map((opt, idx) => {
                    const selected = localAnswer.selected === opt.id;
                    const displayLabel = soal.tipe === 'benar_salah' ? opt.id : OPTION_LABELS[idx] || opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void persistAnswer({ selected: opt.id }, localRagu)}
                        className={`flex w-full min-h-[54px] items-center gap-3.5 rounded-2xl border p-3.5 text-left text-base transition ${
                          selected
                            ? 'border-blue-700 bg-blue-50 text-blue-950 dark:border-blue-500 dark:bg-blue-950/50 dark:text-white'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-bold ${
                            selected
                              ? 'bg-blue-700 text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {displayLabel}
                        </span>
                        <span className="flex-1 text-sm sm:text-base">
                          <MathText text={opt.teks} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {soal.tipe === 'pg_kompleks' && soal.pilihan && (
                <div className="space-y-3">
                  <p className="text-xs font-medium text-slate-500">
                    Pilih satu atau lebih jawaban yang benar:
                  </p>
                  {soal.pilihan.map((opt, idx) => {
                    const currentList = localAnswer.selected_list || [];
                    const checked = currentList.includes(opt.id);
                    const displayLabel = OPTION_LABELS[idx] || opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const nextList = checked
                            ? currentList.filter((x) => x !== opt.id)
                            : [...currentList, opt.id];
                          void persistAnswer({ selected_list: nextList }, localRagu);
                        }}
                        className={`flex w-full min-h-[54px] items-center gap-3.5 rounded-2xl border p-3.5 text-left text-base transition ${
                          checked
                            ? 'border-blue-700 bg-blue-50 text-blue-950 dark:border-blue-500 dark:bg-blue-950/50 dark:text-white'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-bold ${
                            checked
                              ? 'bg-blue-700 text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {displayLabel}
                        </span>
                        <span className="flex-1 text-sm sm:text-base">
                          <MathText text={opt.teks} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {soal.tipe === 'isian_singkat' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Jawaban Singkat Anda
                  </label>
                  <input
                    type="text"
                    value={localAnswer.text || ''}
                    onChange={(e) => void persistAnswer({ text: e.target.value }, localRagu)}
                    placeholder="Ketik jawaban singkat di sini..."
                    className="mt-2 w-full min-h-[50px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}

              {soal.tipe === 'esai' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Uraian Jawaban Esai Anda
                  </label>
                  <textarea
                    rows={6}
                    value={localAnswer.text || ''}
                    onChange={(e) => void persistAnswer({ text: e.target.value }, localRagu)}
                    placeholder="Tuliskan jawaban lengkap Anda di sini..."
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-4 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}

              {/* Navigasi Sebelumnya / Selanjutnya */}
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <ChevronLeft className="h-4 w-4" /> Sebelumnya
                </button>

                {currentIndex < totalSoal - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((i) => Math.min(totalSoal - 1, i + 1))}
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800"
                  >
                    Selanjutnya <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSubmit(true)}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Send className="h-4 w-4" /> Selesai Ujian
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Sidebar Navigasi Nomor Soal (Desktop) */}
        <aside className="hidden lg:col-span-4 lg:block">
          <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Navigasi Nomor Soal
            </h3>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {navigasi.map((n) => {
                const isCurrent = n.index === currentIndex;
                return (
                  <button
                    key={n.soal_id}
                    type="button"
                    onClick={() => setCurrentIndex(n.index)}
                    className={`min-h-[44px] rounded-xl font-mono text-sm font-bold tabular-nums transition ${
                      isCurrent
                        ? 'ring-2 ring-blue-700 ring-offset-2 dark:ring-offset-slate-900'
                        : ''
                    } ${
                      n.ragu
                        ? 'bg-amber-400 text-slate-950'
                        : n.terjawab
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {n.index + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap gap-3 text-xs text-slate-500">
              <span>Hijau: Terjawab</span>
              <span>·</span>
              <span>Kuning: Ragu</span>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmit(true)}
              className="mt-5 inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Send className="h-4 w-4" /> Kumpulkan Ujian
            </button>
          </div>
        </aside>
      </main>

      {/* Drawer Navigasi Nomor Soal (Mobile) */}
      {showNavDrawer && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs lg:hidden">
          <div className="w-full max-w-lg rounded-t-3xl border-t border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Pilih Nomor Soal
              </h3>
              <button
                type="button"
                onClick={() => setShowNavDrawer(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid max-h-60 grid-cols-5 gap-2 overflow-y-auto">
              {navigasi.map((n) => (
                <button
                  key={n.soal_id}
                  type="button"
                  onClick={() => {
                    setCurrentIndex(n.index);
                    setShowNavDrawer(false);
                  }}
                  className={`min-h-[44px] rounded-xl font-mono text-sm font-bold tabular-nums ${
                    n.index === currentIndex ? 'ring-2 ring-blue-700' : ''
                  } ${
                    n.ragu
                      ? 'bg-amber-400 text-slate-950'
                      : n.terjawab
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {n.index + 1}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowNavDrawer(false);
                setConfirmSubmit(true);
              }}
              className="mt-5 inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white"
            >
              <Send className="h-4 w-4" /> Selesai & Kumpulkan
            </button>
          </div>
        </div>
      )}

      {/* Modal Peringatan Pelanggaran Bertingkat */}
      {warningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-6 shadow-2xl dark:border-amber-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Peringatan Pelanggaran ({warningModal.count}/{warningModal.batas})
              </h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {warningModal.detail}
            </p>
            <p className="mt-2 text-xs text-red-600 dark:text-red-400">
              Jika mencapai {warningModal.batas} pelanggaran, sesi ujian Anda akan terkunci otomatis dan memerlukan persetujuan pengawas.
            </p>
            <button
              type="button"
              onClick={() => {
                setWarningModal(null);
                if (isDesktop && !isFullscreen) void enterFullscreen();
              }}
              className="mt-5 w-full min-h-[46px] rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Saya Mengerti & Kembali ke Ujian
            </button>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Pengumpulan */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Kumpulkan Ujian Sekarang?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Terjawab:{' '}
              <strong className="font-mono tabular-nums">
                {navigasi.filter((n) => n.terjawab).length} / {totalSoal}
              </strong>{' '}
              soal. Setelah dikumpulkan, jawaban tidak dapat diubah lagi.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinishExam()}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? 'Mengirim...' : 'Ya, Kumpulkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator pendingCount={pendingQueueCount} />
    </div>
  );
};
