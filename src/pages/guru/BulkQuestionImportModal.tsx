import React, { useState } from 'react';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  downloadQuestionTemplateCSV,
  downloadQuestionTemplateExcel,
  parseQuestionSpreadsheet,
  parseQuestionWordDocx,
  type ParsedQuestionRow,
} from '../../lib/importExport';

interface BulkQuestionImportModalProps {
  open: boolean;
  onClose: () => void;
  bankId: string;
  ownerId: string;
  onImported: () => void;
}

export const BulkQuestionImportModal: React.FC<BulkQuestionImportModalProps> = ({
  open,
  onClose,
  bankId,
  ownerId,
  onImported,
}) => {
  const [rows, setRows] = useState<ParsedQuestionRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setFileName(file.name);
    setParsing(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'docx') {
        const parsed = await parseQuestionWordDocx(file);
        setRows(parsed);
      } else {
        const parsed = await parseQuestionSpreadsheet(file);
        setRows(parsed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca berkas soal.');
      setRows([]);
    } finally {
      setParsing(false);
    }
  };

  const validRows = rows.filter((r) => r.valid);

  const handleSaveAll = async () => {
    if (!supabase || validRows.length === 0) return;
    setSaving(true);
    setError('');
    try {
      for (const row of validRows) {
        const { data: inserted, error: insErr } = await supabase
          .from('soal')
          .insert({
            bank_soal_id: bankId,
            tipe: row.tipe,
            teks: row.teks,
            pilihan: row.pilihan,
            bobot: row.bobot,
            tingkat_kesulitan: row.tingkat_kesulitan,
            pembuat_id: ownerId,
          })
          .select('id')
          .single();
        if (insErr || !inserted) throw insErr || new Error('Gagal menyimpan soal.');

        const { error: keyErr } = await supabase.from('kunci_jawaban').insert({
          soal_id: inserted.id,
          kunci: row.kunci,
        });
        if (keyErr) throw keyErr;
      }

      setRows([]);
      setFileName('');
      onImported();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan hasil impor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Impor Soal Massal (Excel, CSV, atau Word .docx)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-white">Unduh Template & Format Word:</p>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={downloadQuestionTemplateExcel}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-4 w-4" /> Unduh Template Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={downloadQuestionTemplateCSV}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-4 w-4" /> Unduh Template CSV (.csv)
              </button>
            </div>
            <p className="mt-3">
              Untuk berkas <strong>Word (.docx)</strong>, pisahkan setiap soal dengan baris <code className="font-mono">---</code> menggunakan format:{' '}
              <code className="font-mono">TIPE: pg</code>, <code className="font-mono">SOAL: ...</code>,{' '}
              <code className="font-mono">A. ...</code>, <code className="font-mono">B. ...</code>,{' '}
              <code className="font-mono">KUNCI: A</code>, <code className="font-mono">BOBOT: 2</code>,{' '}
              <code className="font-mono">KESULITAN: sedang</code>.
            </p>
          </div>

          <label className="flex min-h-[92px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-center hover:border-blue-500 dark:border-slate-700 dark:bg-slate-950">
            <Upload className="h-6 w-6 text-blue-700 dark:text-blue-400" />
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {fileName ? `Berkas dipilih: ${fileName}` : 'Pilih berkas .xlsx, .csv, atau .docx untuk pratinjau'}
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.docx"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}

          {parsing && (
            <p className="text-sm text-slate-500">Membaca dan memvalidasi soal...</p>
          )}

          {rows.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>
                  Pratinjau: <strong className="tabular-nums">{validRows.length}</strong> valid dari{' '}
                  <strong className="tabular-nums">{rows.length}</strong> soal terbaca
                </span>
              </div>
              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-3 py-2.5">Tipe</th>
                      <th className="px-3 py-2.5">Pertanyaan</th>
                      <th className="px-3 py-2.5">Bobot</th>
                      <th className="px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {rows.map((r, i) => (
                      <tr key={i} className="bg-white dark:bg-slate-900">
                        <td className="px-3 py-2 font-mono tabular-nums">{i + 1}</td>
                        <td className="px-3 py-2 font-mono">{r.tipe}</td>
                        <td className="max-w-xs truncate px-3 py-2">{r.teks || '-'}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{r.bobot}</td>
                        <td className="px-3 py-2">
                          {r.valid ? (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">Siap Disimpan</span>
                          ) : (
                            <span className="font-semibold text-red-600 dark:text-red-400">{r.error}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={saving || validRows.length === 0}
              onClick={handleSaveAll}
              className="min-h-[44px] rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : `Simpan ${validRows.length} Soal Valid`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
