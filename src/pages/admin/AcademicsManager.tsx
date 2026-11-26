import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { GuruMapel, Kelas, MataPelajaran, Profile } from '../../types/database';

export const AcademicsManager: React.FC = () => {
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaran[]>([]);
  const [guruList, setGuruList] = useState<Profile[]>([]);
  const [assignments, setAssignments] = useState<GuruMapel[]>([]);
  const [error, setError] = useState('');

  const [namaKelas, setNamaKelas] = useState('');
  const [tingkat, setTingkat] = useState('XII');
  const [jurusan, setJurusan] = useState('Umum');

  const [kodeMapel, setKodeMapel] = useState('');
  const [namaMapel, setNamaMapel] = useState('');

  const [selGuruId, setSelGuruId] = useState('');
  const [selMapelId, setSelMapelId] = useState('');

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    const [{ data: k }, { data: m }, { data: g }, { data: gm }] = await Promise.all([
      supabase.from('kelas').select('*').order('nama'),
      supabase.from('mata_pelajaran').select('*').order('nama'),
      supabase.from('profiles').select('*').eq('role', 'guru').order('nama_lengkap'),
      supabase
        .from('guru_mapel')
        .select('*, guru:guru_id(id, nama_lengkap, username), mata_pelajaran:mapel_id(*)'),
    ]);
    setKelasList((k as Kelas[]) || []);
    setMapelList((m as MataPelajaran[]) || []);
    setGuruList((g as Profile[]) || []);
    setAssignments((gm as unknown as GuruMapel[]) || []);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const addKelas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !namaKelas.trim()) return;
    setError('');
    const { error: err } = await supabase.from('kelas').insert({
      nama: namaKelas.trim(),
      tingkat: tingkat.trim(),
      jurusan: jurusan.trim(),
    });
    if (err) {
      setError(err.message);
      return;
    }
    setNamaKelas('');
    await loadAll();
  };

  const deleteKelas = async (id: string) => {
    if (!supabase) return;
    await supabase.from('kelas').delete().eq('id', id);
    await loadAll();
  };

  const addMapel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !kodeMapel.trim() || !namaMapel.trim()) return;
    setError('');
    const { error: err } = await supabase.from('mata_pelajaran').insert({
      kode: kodeMapel.trim().toUpperCase(),
      nama: namaMapel.trim(),
    });
    if (err) {
      setError(err.message);
      return;
    }
    setKodeMapel('');
    setNamaMapel('');
    await loadAll();
  };

  const deleteMapel = async (id: string) => {
    if (!supabase) return;
    await supabase.from('mata_pelajaran').delete().eq('id', id);
    await loadAll();
  };

  const addAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selGuruId || !selMapelId) return;
    setError('');
    const { error: err } = await supabase.from('guru_mapel').insert({
      guru_id: selGuruId,
      mapel_id: selMapelId,
    });
    if (err) {
      setError(err.message);
      return;
    }
    await loadAll();
  };

  const deleteAssignment = async (id: string) => {
    if (!supabase) return;
    await supabase.from('guru_mapel').delete().eq('id', id);
    await loadAll();
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Kelas, Mata Pelajaran & Penugasan Guru
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Atur rombongan belajar, daftar mata pelajaran, dan hak akses mata pelajaran tiap guru.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Kelas / Rombel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Daftar Kelas / Rombel
          </h3>
          <form onSubmit={addKelas} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="Nama (XII IPA 1)"
              value={namaKelas}
              onChange={(e) => setNamaKelas(e.target.value)}
              className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Tingkat"
              value={tingkat}
              onChange={(e) => setTingkat(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" /> Tambah
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {kelasList.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">Belum ada kelas terdaftar.</p>
            ) : (
              kelasList.map((k) => (
                <div key={k.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{k.nama}</span>
                    <span className="ml-2 text-xs text-slate-500">
                      Tingkat {k.tingkat} · {k.jurusan}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteKelas(k.id)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Mata Pelajaran */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Mata Pelajaran
          </h3>
          <form onSubmit={addMapel} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="Kode (MTK)"
              value={kodeMapel}
              onChange={(e) => setKodeMapel(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              placeholder="Nama Mata Pelajaran"
              value={namaMapel}
              onChange={(e) => setNamaMapel(e.target.value)}
              className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" /> Tambah
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {mapelList.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">Belum ada mata pelajaran.</p>
            ) : (
              mapelList.map((m) => (
                <div key={m.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">
                      {m.kode}
                    </span>
                    <span className="ml-2.5 font-semibold text-slate-900 dark:text-white">
                      {m.nama}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteMapel(m.id)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Penugasan Guru ke Mapel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Penugasan Guru ke Mata Pelajaran
        </h3>
        <form onSubmit={addAssignment} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            required
            value={selGuruId}
            onChange={(e) => setSelGuruId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="">-- Pilih Guru --</option>
            {guruList.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nama_lengkap} (@{g.username})
              </option>
            ))}
          </select>

          <select
            required
            value={selMapelId}
            onChange={(e) => setSelMapelId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="">-- Pilih Mata Pelajaran --</option>
            {mapelList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.kode} — {m.nama}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" /> Tugaskan Guru
          </button>
        </form>

        <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
          {assignments.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">Belum ada penugasan guru-mata pelajaran.</p>
          ) : (
            assignments.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {a.guru?.nama_lengkap}
                  </span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {a.mata_pelajaran?.nama}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteAssignment(a.id)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
