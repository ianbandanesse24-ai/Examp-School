import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { MathText } from '../../components/MathText';
import { QuestionEditorModal } from './QuestionEditorModal';
import { BulkQuestionImportModal } from './BulkQuestionImportModal';
import type { BankSoal, MataPelajaran, Soal } from '../../types/database';

interface QuestionBankManagerProps {
  isAdminMode?: boolean;
}

const TIPE_LABELS: Record<string, string> = {
  pg: 'Pilihan Ganda',
  pg_kompleks: 'PG Kompleks',
  benar_salah: 'Benar / Salah',
  isian_singkat: 'Isian Singkat',
  esai: 'Esai',
};

export const QuestionBankManager: React.FC<QuestionBankManagerProps> = ({
  isAdminMode = false,
}) => {
  const { profile } = useAuth();
  const [banks, setBanks] = useState<BankSoal[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [selectedBank, setSelectedBank] = useState<BankSoal | null>(null);
  const [soalList, setSoalList] = useState<Soal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form bank soal baru
  const [showNewBank, setShowNewBank] = useState(false);
  const [newJudul, setNewJudul] = useState('');
  const [newMapelId, setNewMapelId] = useState('');
  const [newDeskripsi, setNewDeskripsi] = useState('');

  // Modal soal & impor
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSoal, setEditingSoal] = useState<Soal | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const loadBanks = useCallback(async () => {
    if (!supabase || !profile) return;
    setLoading(true);
    setError('');
    try {
      // Muat mapel (jika guru, hanya mapel yang ditugaskan kepadanya)
      if (isAdminMode) {
        const { data: mData } = await supabase
          .from('mata_pelajaran')
          .select('*')
          .order('nama');
        setMapelList((mData as MataPelajaran[]) || []);
      } else {
        const { data: gmData } = await supabase
          .from('guru_mapel')
          .select('mata_pelajaran:mapel_id(*)')
          .eq('guru_id', profile.id);
        const mapped = (gmData || [])
          .map((r) => (r as unknown as { mata_pelajaran: MataPelajaran }).mata_pelajaran)
          .filter(Boolean);
        setMapelList(mapped);
      }

      let query = supabase
        .from('bank_soal')
        .select('*, mata_pelajaran:mapel_id(*), pembuat:pembuat_id(id, nama_lengkap, username)')
        .order('created_at', { ascending: false });

      if (!isAdminMode) {
        query = query.eq('pembuat_id', profile.id);
      }

      const { data: bData, error: bErr } = await query;
      if (bErr) throw bErr;
      setBanks((bData as BankSoal[]) || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat bank soal.');
    } finally {
      setLoading(false);
    }
  }, [profile, isAdminMode]);

  const loadSoal = useCallback(async (bankId: string) => {
    if (!supabase) return;
    const { data, error: sErr } = await supabase
      .from('soal')
      .select('*, kunci_jawaban(soal_id, kunci, catatan_penilaian)')
      .eq('bank_soal_id', bankId)
      .order('created_at', { ascending: true });
    if (sErr) {
      setError(sErr.message);
      return;
    }
    const normalized = (data || []).map((item) => ({
      ...item,
      kunci_jawaban: Array.isArray(item.kunci_jawaban)
        ? item.kunci_jawaban[0] || null
        : item.kunci_jawaban,
    })) as Soal[];
    setSoalList(normalized);
  }, []);

  useEffect(() => {
    void loadBanks();
  }, [loadBanks]);

  useEffect(() => {
    if (selectedBank) {
      void loadSoal(selectedBank.id);
    }
  }, [selectedBank, loadSoal]);

  const handleCreateBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !newJudul.trim() || !newMapelId) return;
    setError('');
    const { error: insErr } = await supabase.from('bank_soal').insert({
      judul: newJudul.trim(),
      mapel_id: newMapelId,
      deskripsi: newDeskripsi.trim() || null,
      pembuat_id: profile.id,
    });
    if (insErr) {
      setError(insErr.message);
      return;
    }
    setNewJudul('');
    setNewDeskripsi('');
    setShowNewBank(false);
    await loadBanks();
  };

  const handleDeleteBank = async (id: string) => {
    if (!supabase) return;
    const { error: delErr } = await supabase.from('bank_soal').delete().eq('id', id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    if (selectedBank?.id === id) setSelectedBank(null);
    await loadBanks();
  };

  const handleDeleteSoal = async (id: string) => {
    if (!supabase || !selectedBank) return;
    const { error: delErr } = await supabase.from('soal').delete().eq('id', id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    await loadSoal(selectedBank.id);
  };

  if (selectedBank) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedBank(null)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" /> Kembali
            </button>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {selectedBank.judul}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedBank.mata_pelajaran?.nama} ·{' '}
                <span className="tabular-nums">{soalList.length}</span> butir soal
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <FileSpreadsheet className="h-4 w-4" /> Impor Excel/CSV/Word
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingSoal(null);
                setEditorOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" /> Tambah Soal
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        {soalList.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
              Bank soal ini masih kosong. Tambahkan soal satu per satu atau impor massal dari Excel/CSV/Word.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {soalList.map((s, idx) => (
              <div
                key={s.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      #{idx + 1}
                    </span>{' '}
                    · {TIPE_LABELS[s.tipe]} · Bobot{' '}
                    <span className="font-mono tabular-nums">{s.bobot}</span> · Kesulitan:{' '}
                    <span className="capitalize">{s.tingkat_kesulitan}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSoal(s);
                        setEditorOpen(true);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSoal(s.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Hapus
                    </button>
                  </div>
                </div>

                <div className="mt-3 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                  <MathText text={s.teks} />
                </div>

                {s.gambar_url && (
                  <img
                    src={s.gambar_url}
                    alt={`Ilustrasi soal ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="mt-3 max-h-48 rounded-xl border border-slate-200 object-contain dark:border-slate-800"
                  />
                )}

                {s.pilihan && s.pilihan.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {s.pilihan.map((p) => {
                      const k = s.kunci_jawaban?.kunci;
                      const isCorrect =
                        k?.correct === p.id || (k?.correct_list || []).includes(p.id);
                      return (
                        <div
                          key={p.id}
                          className={`rounded-lg border px-3 py-2 text-xs ${
                            isCorrect
                              ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                              : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                          }`}
                        >
                          <span className="font-mono font-bold">{p.id}.</span>{' '}
                          <MathText text={p.teks} />
                        </div>
                      );
                    })}
                  </div>
                )}

                {s.tipe === 'isian_singkat' && s.kunci_jawaban?.kunci?.accepted && (
                  <p className="mt-3 text-xs text-emerald-700 dark:text-emerald-400">
                    Kunci diterima: {s.kunci_jawaban.kunci.accepted.join(' | ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <QuestionEditorModal
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          bankId={selectedBank.id}
          ownerId={selectedBank.pembuat_id}
          editingSoal={editingSoal}
          onSaved={() => void loadSoal(selectedBank.id)}
        />

        <BulkQuestionImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          bankId={selectedBank.id}
          ownerId={selectedBank.pembuat_id}
          onImported={() => void loadSoal(selectedBank.id)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {isAdminMode ? 'Semua Bank Soal Guru' : 'Bank Soal Saya'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isAdminMode
              ? 'Kelola seluruh bank soal dan butir soal dari semua guru.'
              : 'Anda hanya dapat membuat dan mengelola soal pada mata pelajaran yang ditugaskan kepada Anda.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewBank((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
        >
          <FolderPlus className="h-4 w-4" /> Buat Bank Soal
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </div>
      )}

      {showNewBank && (
        <form
          onSubmit={handleCreateBank}
          className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Bank Soal Baru
          </h3>
          {mapelList.length === 0 ? (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              Belum ada mata pelajaran yang ditugaskan kepada akun Anda. Hubungi Admin untuk menugaskan mata pelajaran.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Judul Bank Soal
                  </label>
                  <input
                    type="text"
                    required
                    value={newJudul}
                    onChange={(e) => setNewJudul(e.target.value)}
                    placeholder="Contoh: UTS Matematika Kelas XII"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Mata Pelajaran
                  </label>
                  <select
                    required
                    value={newMapelId}
                    onChange={(e) => setNewMapelId(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">-- Pilih Mata Pelajaran --</option>
                    {mapelList.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.kode} — {m.nama}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Deskripsi (Opsional)
                </label>
                <input
                  type="text"
                  value={newDeskripsi}
                  onChange={(e) => setNewDeskripsi(e.target.value)}
                  placeholder="Catatan singkat materi ujian"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowNewBank(false)}
                  className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Simpan Bank Soal
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : banks.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Belum ada bank soal. Klik <strong>Buat Bank Soal</strong> untuk memulai.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {banks.map((b) => (
            <div
              key={b.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {b.mata_pelajaran?.nama || 'Mata Pelajaran'}
                  {isAdminMode && b.pembuat ? ` · ${b.pembuat.nama_lengkap}` : ''}
                </p>
                <h3 className="mt-1.5 font-display text-base font-bold text-slate-900 dark:text-white">
                  {b.judul}
                </h3>
                {b.deskripsi && (
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                    {b.deskripsi}
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedBank(b)}
                  className="min-h-[40px] rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                >
                  Kelola Butir Soal
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteBank(b.id)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  title="Hapus bank soal"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
