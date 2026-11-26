import React, { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, CheckSquare, Edit3, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import type { BankSoal, Kelas, MataPelajaran, Soal, Ujian } from '../../types/database';

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

export const ExamsManager: React.FC = () => {
  const { profile, settings } = useAuth();
  const [exams, setExams] = useState<Ujian[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [banks, setBanks] = useState<BankSoal[]>([]);
  const [soalList, setSoalList] = useState<Soal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Ujian | null>(null);

  // Form fields
  const [judul, setJudul] = useState('');
  const [mapelId, setMapelId] = useState('');
  const [mulai, setMulai] = useState('');
  const [selesai, setSelesai] = useState('');
  const [durasiMenit, setDurasiMenit] = useState(60);
  const [kkm, setKkm] = useState(75);
  const [batasPelanggaran, setBatasPelanggaran] = useState(settings.ambang_batas_pelanggaran || 3);
  const [acakSoal, setAcakSoal] = useState(true);
  const [acakPilihan, setAcakPilihan] = useState(true);
  const [tampilkanHasil, setTampilkanHasil] = useState(true);
  const [wajibKamera, setWajibKamera] = useState(false);
  const [selectedKelas, setSelectedKelas] = useState<string[]>([]);
  const [selectedSoal, setSelectedSoal] = useState<string[]>([]);
  const [filterBankId, setFilterBankId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      const [{ data: u }, { data: m }, { data: k }, { data: b }, { data: s }] = await Promise.all([
        supabase
          .from('ujian')
          .select('*, mata_pelajaran:mapel_id(*), ujian_kelas(kelas_id, kelas:kelas_id(*))')
          .order('mulai', { ascending: false }),
        supabase.from('mata_pelajaran').select('*').order('nama'),
        supabase.from('kelas').select('*').order('nama'),
        supabase.from('bank_soal').select('*').order('judul'),
        supabase.from('soal').select('*').order('created_at', { ascending: true }),
      ]);
      setExams((u as unknown as Ujian[]) || []);
      setMapelList((m as MataPelajaran[]) || []);
      setKelasList((k as Kelas[]) || []);
      setBanks((b as BankSoal[]) || []);
      setSoalList((s as Soal[]) || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openNew = () => {
    const now = new Date();
    const end = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    setEditingExam(null);
    setJudul('');
    setMapelId(mapelList[0]?.id || '');
    setMulai(toLocalInput(now.toISOString()));
    setSelesai(toLocalInput(end.toISOString()));
    setDurasiMenit(60);
    setKkm(75);
    setBatasPelanggaran(settings.ambang_batas_pelanggaran || 3);
    setAcakSoal(true);
    setAcakPilihan(true);
    setTampilkanHasil(true);
    setWajibKamera(false);
    setSelectedKelas([]);
    setSelectedSoal([]);
    setFilterBankId('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = async (u: Ujian) => {
    if (!supabase) return;
    setEditingExam(u);
    setJudul(u.judul);
    setMapelId(u.mapel_id);
    setMulai(toLocalInput(u.mulai));
    setSelesai(toLocalInput(u.selesai));
    setDurasiMenit(u.durasi_menit);
    setKkm(u.kkm);
    setBatasPelanggaran(u.batas_pelanggaran);
    setAcakSoal(u.acak_soal);
    setAcakPilihan(u.acak_pilihan);
    setTampilkanHasil(u.tampilkan_hasil);
    setWajibKamera(u.wajib_kamera);
    setSelectedKelas((u.ujian_kelas || []).map((uk) => uk.kelas_id));

    const { data: usData } = await supabase
      .from('ujian_soal')
      .select('soal_id')
      .eq('ujian_id', u.id)
      .order('urutan');
    setSelectedSoal((usData || []).map((x) => x.soal_id));
    setFilterBankId('');
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile) return;
    setError('');

    if (selectedKelas.length === 0) {
      setError('Pilih minimal satu kelas peserta.');
      return;
    }
    if (selectedSoal.length === 0) {
      setError('Pilih minimal satu butir soal untuk ujian ini.');
      return;
    }
    const startIso = new Date(mulai).toISOString();
    const endIso = new Date(selesai).toISOString();
    if (new Date(endIso) <= new Date(startIso)) {
      setError('Waktu selesai harus lebih lambat dari waktu mulai.');
      return;
    }

    setSaving(true);
    try {
      let ujianId = editingExam?.id;
      const payload = {
        judul: judul.trim(),
        mapel_id: mapelId,
        mulai: startIso,
        selesai: endIso,
        durasi_menit: durasiMenit,
        acak_soal: acakSoal,
        acak_pilihan: acakPilihan,
        kkm,
        batas_pelanggaran: batasPelanggaran,
        tampilkan_hasil: tampilkanHasil,
        wajib_kamera: wajibKamera,
        dibuat_oleh: profile.id,
      };

      if (editingExam) {
        const { error: updErr } = await supabase
          .from('ujian')
          .update(payload)
          .eq('id', editingExam.id);
        if (updErr) throw updErr;
      } else {
        const { data: ins, error: insErr } = await supabase
          .from('ujian')
          .insert(payload)
          .select('id')
          .single();
        if (insErr || !ins) throw insErr || new Error('Gagal membuat jadwal ujian.');
        ujianId = ins.id;
      }

      // Sinkronkan kelas peserta
      await supabase.from('ujian_kelas').delete().eq('ujian_id', ujianId);
      const { error: ukErr } = await supabase.from('ujian_kelas').insert(
        selectedKelas.map((kid) => ({ ujian_id: ujianId, kelas_id: kid }))
      );
      if (ukErr) throw ukErr;

      // Sinkronkan soal ujian
      await supabase.from('ujian_soal').delete().eq('ujian_id', ujianId);
      const { error: usErr } = await supabase.from('ujian_soal').insert(
        selectedSoal.map((sid, idx) => ({ ujian_id: ujianId, soal_id: sid, urutan: idx + 1 }))
      );
      if (usErr) throw usErr;

      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal ujian.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExam = async (id: string) => {
    if (!supabase) return;
    await supabase.from('ujian').delete().eq('id', id);
    await loadAll();
  };

  const banksForMapel = banks.filter((b) => !mapelId || b.mapel_id === mapelId);
  const visibleSoal = soalList.filter((s) => {
    if (filterBankId) return s.bank_soal_id === filterBankId;
    return banksForMapel.some((b) => b.id === s.bank_soal_id);
  });

  const selectAllVisibleSoal = () => {
    const ids = new Set(selectedSoal);
    visibleSoal.forEach((s) => ids.add(s.id));
    setSelectedSoal(Array.from(ids));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Penjadwalan Ujian
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Atur jadwal, durasi, kelas peserta, KKM, acak soal/pilihan, serta butir soal ujian.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
        >
          <CalendarPlus className="h-4 w-4" /> Buat Jadwal Ujian
        </button>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      ) : exams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Belum ada jadwal ujian. Klik <strong>Buat Jadwal Ujian</strong> untuk menjadwalkan ujian baru.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {exams.map((u) => (
            <div
              key={u.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {u.mata_pelajaran?.nama} · Durasi{' '}
                  <span className="font-mono tabular-nums">{u.durasi_menit}</span> menit · KKM{' '}
                  <span className="font-mono tabular-nums">{u.kkm}</span>
                </p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                  {u.judul}
                </h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  Mulai: {new Date(u.mulai).toLocaleString('id-ID')} <br />
                  Selesai: {new Date(u.selesai).toLocaleString('id-ID')}
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Kelas: {(u.ujian_kelas || []).map((uk) => uk.kelas?.nama).filter(Boolean).join(', ') || '-'}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Batas pelanggaran: <strong className="tabular-nums">{u.batas_pelanggaran}x</strong>
                  {u.acak_soal ? ' · Acak soal' : ''}
                  {u.wajib_kamera ? ' · Kamera aktif' : ''}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void openEdit(u)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-3 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Ubah
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteExam(u.id)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingExam ? 'Ubah Jadwal Ujian' : 'Buat Jadwal Ujian Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-5">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Judul Ujian
                  </label>
                  <input
                    type="text"
                    required
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    placeholder="Penilaian Akhir Semester Matematika"
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Mata Pelajaran
                  </label>
                  <select
                    required
                    value={mapelId}
                    onChange={(e) => setMapelId(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Waktu Mulai
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={mulai}
                    onChange={(e) => setMulai(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Waktu Selesai
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={selesai}
                    onChange={(e) => setSelesai(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={5}
                    value={durasiMenit}
                    onChange={(e) => setDurasiMenit(Number(e.target.value) || 60)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Nilai KKM
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={kkm}
                    onChange={(e) => setKkm(Number(e.target.value) || 75)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Batas Pelanggaran
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={batasPelanggaran}
                    onChange={(e) => setBatasPelanggaran(Number(e.target.value) || 3)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={acakSoal}
                    onChange={(e) => setAcakSoal(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Acak urutan soal</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={acakPilihan}
                    onChange={(e) => setAcakPilihan(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Acak pilihan jawaban</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tampilkanHasil}
                    onChange={(e) => setTampilkanHasil(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Tampilkan nilai ke siswa</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={wajibKamera}
                    onChange={(e) => setWajibKamera(e.target.checked)}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Aktifkan foto kamera berkala</span>
                </label>
              </div>

              {/* Pilih Kelas */}
              <div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Kelas Peserta ({selectedKelas.length} dipilih)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {kelasList.map((k) => {
                    const checked = selectedKelas.includes(k.id);
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() =>
                          setSelectedKelas((prev) =>
                            checked ? prev.filter((x) => x !== k.id) : [...prev, k.id]
                          )
                        }
                        className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition ${
                          checked
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                        }`}
                      >
                        {k.nama}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pilih Soal */}
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pilih Butir Soal ({selectedSoal.length} soal terpilih)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={filterBankId}
                      onChange={(e) => setFilterBankId(e.target.value)}
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">Semua Bank Mapel Ini</option>
                      {banksForMapel.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.judul}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={selectAllVisibleSoal}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <CheckSquare className="h-3.5 w-3.5" /> Pilih Semua
                    </button>
                  </div>
                </div>

                <div className="mt-3 max-h-56 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
                  {visibleSoal.length === 0 ? (
                    <p className="py-4 text-xs text-slate-500">
                      Tidak ada soal tersedia untuk mata pelajaran ini.
                    </p>
                  ) : (
                    visibleSoal.map((s) => {
                      const checked = selectedSoal.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className="flex cursor-pointer items-start gap-3 py-2.5 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedSoal((prev) =>
                                checked ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                              )
                            }
                            className="mt-0.5 h-4 w-4 accent-blue-700 shrink-0"
                          />
                          <span className="flex-1 text-slate-700 dark:text-slate-200">
                            <strong className="font-mono uppercase">[{s.tipe}]</strong> {s.teks}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
