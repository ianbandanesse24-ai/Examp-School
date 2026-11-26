import React, { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { MathText } from '../../components/MathText';

interface EssayAnswerRow {
  sesi_id: string;
  soal_id: string;
  jawaban: { text?: string };
  nilai_manual: number | null;
  komentar_guru: string | null;
  soal: { id: string; teks: string; bobot: number; tipe: string };
  sesi_ujian: {
    id: string;
    status: string;
    siswa: { nama_lengkap: string; username: string } | null;
    ujian: { judul: string } | null;
  };
}

export const EssayGradingPanel: React.FC<{ isAdminMode?: boolean }> = ({
  isAdminMode = false,
}) => {
  const { profile } = useAuth();
  const [items, setItems] = useState<EssayAnswerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const loadEssays = useCallback(async () => {
    if (!supabase || !profile) return;
    setLoading(true);
    try {
      let query = supabase
        .from('jawaban')
        .select(
          `
          sesi_id,
          soal_id,
          jawaban,
          nilai_manual,
          komentar_guru,
          soal:soal_id!inner(id, teks, bobot, tipe, pembuat_id),
          sesi_ujian:sesi_id!inner(
            id,
            status,
            siswa:siswa_id(nama_lengkap, username),
            ujian:ujian_id(judul)
          )
        `
        )
        .eq('soal.tipe', 'esai');

      if (!isAdminMode) {
        query = query.eq('soal.pembuat_id', profile.id);
      }

      const { data } = await query;
      const rows = (data as unknown as EssayAnswerRow[]) || [];
      setItems(rows);

      const sMap: Record<string, string> = {};
      const cMap: Record<string, string> = {};
      rows.forEach((r) => {
        const key = `${r.sesi_id}_${r.soal_id}`;
        sMap[key] = r.nilai_manual !== null ? String(r.nilai_manual) : '';
        cMap[key] = r.komentar_guru || '';
      });
      setScores(sMap);
      setComments(cMap);
    } finally {
      setLoading(false);
    }
  }, [profile, isAdminMode]);

  useEffect(() => {
    void loadEssays();
  }, [loadEssays]);

  const handleSaveGrade = async (row: EssayAnswerRow) => {
    if (!supabase) return;
    const key = `${row.sesi_id}_${row.soal_id}`;
    const numScore = Math.min(row.soal.bobot, Math.max(0, Number(scores[key] || 0)));
    setSavingKey(key);
    setMessage('');
    try {
      const { error } = await supabase
        .from('jawaban')
        .update({
          nilai_manual: numScore,
          komentar_guru: comments[key] || null,
        })
        .eq('sesi_id', row.sesi_id)
        .eq('soal_id', row.soal_id);
      if (error) throw error;

      await supabase.rpc('recalculate_session_score', { p_sesi_id: row.sesi_id });
      setMessage('Nilai esai disimpan & nilai akhir siswa telah dihitung ulang.');
      await loadEssays();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Gagal menyimpan nilai esai.');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Penilaian Jawaban Esai
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isAdminMode
            ? 'Koreksi jawaban esai seluruh peserta ujian.'
            : 'Anda hanya melihat jawaban esai untuk soal yang Anda buat sendiri.'}
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          {message}
        </div>
      )}

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Belum ada jawaban esai yang masuk untuk dinilai.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((row) => {
            const key = `${row.sesi_id}_${row.soal_id}`;
            return (
              <div
                key={key}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {row.sesi_ujian?.ujian?.judul} · {row.sesi_ujian?.siswa?.nama_lengkap} (@
                  {row.sesi_ujian?.siswa?.username}) · Bobot Maks:{' '}
                  <span className="font-mono tabular-nums">{row.soal.bobot}</span>
                </p>
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <MathText text={row.soal.teks} />
                </div>
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                  <p className="mb-1 text-xs font-semibold text-slate-500">Jawaban Siswa:</p>
                  <p className="whitespace-pre-wrap">{row.jawaban?.text || '(Kosong)'}</p>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Skor (0 – {row.soal.bobot})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={row.soal.bobot}
                      step={0.5}
                      value={scores[key] ?? ''}
                      onChange={(e) => setScores((p) => ({ ...p, [key]: e.target.value }))}
                      className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Catatan Guru (Opsional)
                    </label>
                    <input
                      type="text"
                      value={comments[key] ?? ''}
                      onChange={(e) => setComments((p) => ({ ...p, [key]: e.target.value }))}
                      placeholder="Umpan balik singkat"
                      className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      disabled={savingKey === key}
                      onClick={() => void handleSaveGrade(row)}
                      className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      <span>{savingKey === key ? 'Menyimpan...' : 'Simpan Nilai'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
