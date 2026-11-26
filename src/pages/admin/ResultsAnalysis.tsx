import React, { useCallback, useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { exportResultsToExcel, exportResultsToPDF } from '../../lib/importExport';
import { EssayGradingPanel } from '../guru/EssayGradingPanel';
import type { ItemAnalysisRow, Kelas, SesiUjian, Ujian } from '../../types/database';

export const ResultsAnalysis: React.FC = () => {
  const { settings } = useAuth();
  const [subTab, setSubTab] = useState<'rekap' | 'analisis' | 'esai'>('rekap');
  const [exams, setExams] = useState<Ujian[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [selectedUjianId, setSelectedUjianId] = useState('');
  const [selectedKelasId, setSelectedKelasId] = useState('all');
  const [sessions, setSessions] = useState<SesiUjian[]>([]);
  const [analysis, setAnalysis] = useState<ItemAnalysisRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMeta = useCallback(async () => {
    if (!supabase) return;
    const [{ data: uData }, { data: kData }] = await Promise.all([
      supabase.from('ujian').select('*').order('mulai', { ascending: false }),
      supabase.from('kelas').select('*').order('nama'),
    ]);
    const ex = (uData as Ujian[]) || [];
    setExams(ex);
    setKelasList((kData as Kelas[]) || []);
    if (ex.length > 0 && !selectedUjianId) {
      setSelectedUjianId(ex[0].id);
    }
  }, [selectedUjianId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const loadResults = useCallback(async () => {
    if (!supabase || !selectedUjianId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ data: sData }, { data: aData }] = await Promise.all([
        supabase
          .from('sesi_ujian')
          .select('*, siswa:siswa_id(id, username, nama_lengkap, kelas_id, kelas:kelas_id(nama))')
          .eq('ujian_id', selectedUjianId)
          .order('nilai', { ascending: false }),
        supabase.rpc('get_exam_item_analysis', { p_ujian_id: selectedUjianId }),
      ]);
      setSessions((sData as unknown as SesiUjian[]) || []);
      setAnalysis((aData as ItemAnalysisRow[]) || []);
    } finally {
      setLoading(false);
    }
  }, [selectedUjianId]);

  useEffect(() => {
    void loadResults();
  }, [loadResults]);

  const currentExam = exams.find((e) => e.id === selectedUjianId);
  const kkm = currentExam?.kkm ?? 75;

  const filteredSessions = sessions.filter((s) => {
    if (selectedKelasId !== 'all' && s.siswa?.kelas_id !== selectedKelasId) return false;
    return true;
  });

  const exportRows = filteredSessions.map((s) => {
    const score = Number(s.nilai ?? 0);
    return {
      username: s.siswa?.username || '-',
      nama_lengkap: s.siswa?.nama_lengkap || '-',
      kelas: s.siswa?.kelas?.nama || '-',
      status: s.status,
      nilai: score,
      kkm,
      keterangan: s.status === 'diskualifikasi' ? 'Diskualifikasi' : score >= kkm ? 'Tuntas' : 'Belum Tuntas',
      selesai_at: s.selesai_at ? new Date(s.selesai_at).toLocaleString('id-ID') : '-',
    };
  });

  const avgScore =
    filteredSessions.length > 0
      ? (
          filteredSessions.reduce((acc, s) => acc + Number(s.nilai ?? 0), 0) /
          filteredSessions.length
        ).toFixed(2)
      : '0.00';

  const passedCount = filteredSessions.filter(
    (s) => s.status === 'selesai' && Number(s.nilai ?? 0) >= kkm
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Hasil Ujian & Analisis Butir Soal
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Rekap nilai per kelas, ekspor ke Excel/PDF, analisis tingkat kesukaran butir soal, dan koreksi esai.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'rekap', label: 'Rekap Nilai' },
              { id: 'analisis', label: 'Analisis Butir Soal' },
              { id: 'esai', label: 'Koreksi Esai' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition ${
                subTab === t.id
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'esai' ? (
        <EssayGradingPanel isAdminMode={true} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedUjianId}
                onChange={(e) => setSelectedUjianId(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-900"
              >
                {exams.length === 0 && <option value="">Belum ada ujian</option>}
                {exams.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.judul}
                  </option>
                ))}
              </select>

              {subTab === 'rekap' && (
                <select
                  value={selectedKelasId}
                  onChange={(e) => setSelectedKelasId(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <option value="all">Semua Kelas</option>
                  {kelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {subTab === 'rekap' && currentExam && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportResultsToExcel(currentExam.judul, exportRows)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Ekspor Excel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportResultsToPDF(settings.nama_sekolah, currentExam.judul, exportRows)
                  }
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <FileDown className="h-4 w-4" /> Ekspor PDF
                </button>
              </div>
            )}
          </div>

          {subTab === 'rekap' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500">Total Peserta</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {filteredSessions.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500">Rata-Rata Nilai (KKM {kkm})</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{avgScore}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500">Lulus KKM</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600">
                    {passedCount}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Username</th>
                      <th className="px-4 py-3">Nama Lengkap</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Nilai</th>
                      <th className="px-4 py-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          Memuat rekap nilai...
                        </td>
                      </tr>
                    ) : exportRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          Belum ada data nilai untuk ujian ini.
                        </td>
                      </tr>
                    ) : (
                      exportRows.map((r, i) => (
                        <tr key={i}>
                          <td className="px-4 py-3 font-mono text-xs">{r.username}</td>
                          <td className="px-4 py-3 font-medium">{r.nama_lengkap}</td>
                          <td className="px-4 py-3">{r.kelas}</td>
                          <td className="px-4 py-3 text-xs capitalize">{r.status}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                            {r.nilai}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span
                              className={
                                r.keterangan === 'Tuntas'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }
                            >
                              {r.keterangan}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {subTab === 'analisis' && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3">Tipe</th>
                    <th className="px-4 py-3">Cuplikan Soal</th>
                    <th className="px-4 py-3 text-right">Bobot</th>
                    <th className="px-4 py-3 text-right">Benar / Peserta</th>
                    <th className="px-4 py-3 text-right">Indeks Kesukaran</th>
                    <th className="px-4 py-3">Kategori Empiris</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {analysis.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        Belum ada data analisis butir soal.
                      </td>
                    </tr>
                  ) : (
                    analysis.map((row) => {
                      const p = Number(row.indeks_kesukaran);
                      const kategori = p >= 0.7 ? 'Mudah' : p >= 0.3 ? 'Sedang' : 'Sukar';
                      return (
                        <tr key={row.soal_id}>
                          <td className="px-4 py-3 font-mono tabular-nums">{row.urutan}</td>
                          <td className="px-4 py-3 font-mono text-xs">{row.tipe}</td>
                          <td className="max-w-md truncate px-4 py-3 text-xs">
                            {row.cuplikan_teks}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {row.bobot}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {row.jumlah_benar} / {row.total_peserta}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                            {p.toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">{kategori}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};
