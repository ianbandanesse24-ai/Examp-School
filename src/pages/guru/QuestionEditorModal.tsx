import React, { useEffect, useState } from 'react';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { MathText } from '../../components/MathText';
import type {
  KunciJawabanPayload,
  PilihanItem,
  Soal,
  TingkatKesulitan,
  TipeSoal,
} from '../../types/database';

interface QuestionEditorModalProps {
  open: boolean;
  onClose: () => void;
  bankId: string;
  ownerId: string;
  editingSoal: Soal | null;
  onSaved: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  open,
  onClose,
  bankId,
  ownerId,
  editingSoal,
  onSaved,
}) => {
  const [tipe, setTipe] = useState<TipeSoal>('pg');
  const [teks, setTeks] = useState('');
  const [gambarUrl, setGambarUrl] = useState<string>('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [bobot, setBobot] = useState<number>(1);
  const [kesulitan, setKesulitan] = useState<TingkatKesulitan>('sedang');

  const [pilihan, setPilihan] = useState<PilihanItem[]>([
    { id: 'A', teks: '' },
    { id: 'B', teks: '' },
    { id: 'C', teks: '' },
    { id: 'D', teks: '' },
  ]);
  const [pgCorrect, setPgCorrect] = useState('A');
  const [pgKompleksCorrect, setPgKompleksCorrect] = useState<string[]>(['A']);
  const [bsCorrect, setBsCorrect] = useState<'B' | 'S'>('B');
  const [isianAccepted, setIsianAccepted] = useState('');
  const [esaiRubrik, setEsaiRubrik] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingSoal) {
      setTipe(editingSoal.tipe);
      setTeks(editingSoal.teks);
      setGambarUrl(editingSoal.gambar_url || '');
      setBobot(editingSoal.bobot || 1);
      setKesulitan(editingSoal.tingkat_kesulitan || 'sedang');
      if (editingSoal.pilihan && editingSoal.pilihan.length > 0) {
        setPilihan(editingSoal.pilihan);
      } else {
        setPilihan([
          { id: 'A', teks: '' },
          { id: 'B', teks: '' },
          { id: 'C', teks: '' },
          { id: 'D', teks: '' },
        ]);
      }
      const k = editingSoal.kunci_jawaban?.kunci || {};
      setPgCorrect(k.correct || 'A');
      setPgKompleksCorrect(k.correct_list || ['A']);
      setBsCorrect(k.correct === 'S' ? 'S' : 'B');
      setIsianAccepted((k.accepted || []).join(' | '));
      setEsaiRubrik(k.rubrik || '');
    } else {
      setTipe('pg');
      setTeks('');
      setGambarUrl('');
      setBobot(1);
      setKesulitan('sedang');
      setPilihan([
        { id: 'A', teks: '' },
        { id: 'B', teks: '' },
        { id: 'C', teks: '' },
        { id: 'D', teks: '' },
      ]);
      setPgCorrect('A');
      setPgKompleksCorrect(['A']);
      setBsCorrect('B');
      setIsianAccepted('');
      setEsaiRubrik('');
    }
  }, [open, editingSoal]);

  if (!open) return null;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabase) return;
    if (file.size > 3 * 1024 * 1024) {
      setError('Ukuran gambar maksimal 3 MB.');
      return;
    }
    setUploadingImg(true);
    setError('');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `${ownerId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from('soal-images').upload(path, file);
      if (upErr) throw upErr;
      const { data } = supabase.storage.from('soal-images').getPublicUrl(path);
      setGambarUrl(data.publicUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah gambar soal.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleAddOption = () => {
    if (pilihan.length >= 5) return;
    const nextLetter = LETTERS[pilihan.length];
    setPilihan([...pilihan, { id: nextLetter, teks: '' }]);
  };

  const handleRemoveOption = (idx: number) => {
    if (pilihan.length <= 2) return;
    const updated = pilihan
      .filter((_, i) => i !== idx)
      .map((item, i) => ({ ...item, id: LETTERS[i] }));
    setPilihan(updated);
  };

  const toggleKompleks = (id: string) => {
    setPgKompleksCorrect((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError('');

    if (!teks.trim()) {
      setError('Teks pertanyaan wajib diisi.');
      return;
    }

    let finalPilihan: PilihanItem[] | null = null;
    let finalKunci: KunciJawabanPayload = {};

    if (tipe === 'pg' || tipe === 'pg_kompleks') {
      const cleaned = pilihan.filter((p) => p.teks.trim() !== '');
      if (cleaned.length < 2) {
        setError('Minimal isi 2 pilihan jawaban.');
        return;
      }
      finalPilihan = cleaned.map((p, idx) => ({ id: LETTERS[idx], teks: p.teks.trim() }));
      if (tipe === 'pg') {
        if (!finalPilihan.some((p) => p.id === pgCorrect)) {
          setError('Pilih kunci jawaban yang valid.');
          return;
        }
        finalKunci = { correct: pgCorrect };
      } else {
        const validCorrect = pgKompleksCorrect.filter((id) =>
          finalPilihan!.some((p) => p.id === id)
        );
        if (validCorrect.length === 0) {
          setError('Pilih minimal satu kunci jawaban untuk pilihan ganda kompleks.');
          return;
        }
        finalKunci = { correct_list: validCorrect };
      }
    } else if (tipe === 'benar_salah') {
      finalPilihan = [
        { id: 'B', teks: 'Benar' },
        { id: 'S', teks: 'Salah' },
      ];
      finalKunci = { correct: bsCorrect };
    } else if (tipe === 'isian_singkat') {
      const accepted = isianAccepted
        .split('|')
        .map((x) => x.trim())
        .filter(Boolean);
      if (accepted.length === 0) {
        setError('Masukkan minimal satu jawaban benar untuk isian singkat.');
        return;
      }
      finalKunci = { accepted };
    } else {
      finalKunci = { rubrik: esaiRubrik.trim() || 'Penilaian manual guru.' };
    }

    setSaving(true);
    try {
      let soalId = editingSoal?.id;
      if (editingSoal) {
        const { error: updErr } = await supabase
          .from('soal')
          .update({
            tipe,
            teks: teks.trim(),
            gambar_url: gambarUrl || null,
            pilihan: finalPilihan,
            bobot,
            tingkat_kesulitan: kesulitan,
          })
          .eq('id', editingSoal.id);
        if (updErr) throw updErr;
      } else {
        const { data: ins, error: insErr } = await supabase
          .from('soal')
          .insert({
            bank_soal_id: bankId,
            tipe,
            teks: teks.trim(),
            gambar_url: gambarUrl || null,
            pilihan: finalPilihan,
            bobot,
            tingkat_kesulitan: kesulitan,
            pembuat_id: ownerId,
          })
          .select('id')
          .single();
        if (insErr || !ins) throw insErr || new Error('Gagal menyimpan soal.');
        soalId = ins.id;
      }

      const { error: keyErr } = await supabase.from('kunci_jawaban').upsert({
        soal_id: soalId,
        kunci: finalKunci,
        updated_at: new Date().toISOString(),
      });
      if (keyErr) throw keyErr;

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan soal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {editingSoal ? 'Ubah Soal' : 'Tambah Soal Baru'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Jenis Soal
              </label>
              <select
                value={tipe}
                onChange={(e) => setTipe(e.target.value as TipeSoal)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="pg">Pilihan Ganda</option>
                <option value="pg_kompleks">Pilihan Ganda Kompleks</option>
                <option value="benar_salah">Benar / Salah</option>
                <option value="isian_singkat">Isian Singkat</option>
                <option value="esai">Esai</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Tingkat Kesulitan
              </label>
              <select
                value={kesulitan}
                onChange={(e) => setKesulitan(e.target.value as TingkatKesulitan)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="mudah">Mudah</option>
                <option value="sedang">Sedang</option>
                <option value="sulit">Sulit</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Bobot Nilai
              </label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={bobot}
                onChange={(e) => setBobot(Number(e.target.value) || 1)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Pertanyaan (dukung rumus matematika: <code className="font-mono">$x^2 + y^2$</code> atau{' '}
                <code className="font-mono">$$\frac{'{a}'}{'{b}'}$$</code>)
              </label>
            </div>
            <textarea
              rows={4}
              value={teks}
              onChange={(e) => setTeks(e.target.value)}
              placeholder="Tuliskan isi pertanyaan di sini..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            {teks.includes('$') && (
              <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-950">
                <p className="mb-1 text-xs font-semibold text-slate-500">Pratinjau Rumus:</p>
                <MathText text={teks} />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Gambar Pendukung (Opsional · Maks. 3 MB)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                <ImagePlus className="h-4 w-4" />
                <span>{uploadingImg ? 'Mengunggah...' : 'Unggah Gambar'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                  disabled={uploadingImg}
                />
              </label>
              {gambarUrl && (
                <div className="flex items-center gap-3">
                  <img
                    src={gambarUrl}
                    alt="Pratinjau gambar soal"
                    referrerPolicy="no-referrer"
                    className="h-16 w-24 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => setGambarUrl('')}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Hapus Gambar
                  </button>
                </div>
              )}
            </div>
          </div>

          {(tipe === 'pg' || tipe === 'pg_kompleks') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Pilihan Jawaban & Kunci ({tipe === 'pg' ? 'Pilih 1 benar' : 'Centang semua yang benar'})
                </label>
                {pilihan.length < 5 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    <Plus className="h-3.5 w-3.5" /> Tambah Opsi
                  </button>
                )}
              </div>

              {pilihan.map((opt, idx) => (
                <div key={opt.id} className="flex items-center gap-2.5">
                  {tipe === 'pg' ? (
                    <input
                      type="radio"
                      name="pg_correct"
                      checked={pgCorrect === opt.id}
                      onChange={() => setPgCorrect(opt.id)}
                      className="h-5 w-5 accent-blue-700 shrink-0"
                      title={`Jadikan ${opt.id} kunci jawaban`}
                    />
                  ) : (
                    <input
                      type="checkbox"
                      checked={pgKompleksCorrect.includes(opt.id)}
                      onChange={() => toggleKompleks(opt.id)}
                      className="h-5 w-5 accent-blue-700 shrink-0"
                      title={`Tandai ${opt.id} sebagai bagian kunci jawaban`}
                    />
                  )}
                  <span className="w-7 text-center font-mono text-sm font-bold text-slate-700 dark:text-slate-300">
                    {opt.id}.
                  </span>
                  <input
                    type="text"
                    value={opt.teks}
                    onChange={(e) => {
                      const next = [...pilihan];
                      next[idx] = { ...opt, teks: e.target.value };
                      setPilihan(next);
                    }}
                    placeholder={`Isi pilihan ${opt.id}`}
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {pilihan.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tipe === 'benar_salah' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Kunci Jawaban Benar / Salah
              </label>
              <div className="mt-2 flex gap-3">
                {(['B', 'S'] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setBsCorrect(val)}
                    className={`min-h-[44px] rounded-xl border px-5 text-sm font-semibold transition ${
                      bsCorrect === val
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {val === 'B' ? 'Benar' : 'Salah'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tipe === 'isian_singkat' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Kunci Jawaban Diterima (pisahkan variasi jawaban benar dengan tanda <code className="font-mono">|</code>)
              </label>
              <input
                type="text"
                value={isianAccepted}
                onChange={(e) => setIsianAccepted(e.target.value)}
                placeholder="Contoh: Jakarta | DKI Jakarta"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          )}

          {tipe === 'esai' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Rubrik / Pedoman Penilaian Esai (hanya tampil untuk guru & admin)
              </label>
              <textarea
                rows={3}
                value={esaiRubrik}
                onChange={(e) => setEsaiRubrik(e.target.value)}
                placeholder="Tuliskan poin kunci jawaban untuk membantu koreksi esai..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Soal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
