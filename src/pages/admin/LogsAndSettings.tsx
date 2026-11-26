import React, { useCallback, useEffect, useState } from 'react';
import { ImagePlus, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import type { ActivityLog, Violation } from '../../types/database';

export const LogsAndSettings: React.FC = () => {
  const { settings, refreshSettings } = useAuth();
  const [tab, setTab] = useState<'violations' | 'activity' | 'settings'>('violations');
  const [violations, setViolations] = useState<Violation[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);

  const [namaSekolah, setNamaSekolah] = useState(settings.nama_sekolah);
  const [logoUrl, setLogoUrl] = useState(settings.logo_url || '');
  const [ambangBatas, setAmbangBatas] = useState(settings.ambang_batas_pelanggaran);
  const [kameraDefault, setKameraDefault] = useState(settings.wajib_kamera_opsional);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setNamaSekolah(settings.nama_sekolah);
    setLogoUrl(settings.logo_url || '');
    setAmbangBatas(settings.ambang_batas_pelanggaran);
    setKameraDefault(settings.wajib_kamera_opsional);
  }, [settings]);

  const loadLogs = useCallback(async () => {
    if (!supabase) return;
    const [{ data: v }, { data: a }] = await Promise.all([
      supabase
        .from('violations')
        .select(
          `
          *,
          sesi_ujian:sesi_id(
            ujian_id,
            siswa:siswa_id(nama_lengkap, username),
            ujian:ujian_id(judul)
          )
        `
        )
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('activity_log')
        .select('*, user:user_id(username, nama_lengkap, role)')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    setViolations((v as unknown as Violation[]) || []);
    setActivities((a as unknown as ActivityLog[]) || []);
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabase) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const path = `logo_${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('school-assets').upload(path, file);
    if (!error) {
      const { data } = supabase.storage.from('school-assets').getPublicUrl(path);
      setLogoUrl(data.publicUrl);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setNotice('');
    try {
      const { error } = await supabase
        .from('pengaturan_sistem')
        .update({
          nama_sekolah: namaSekolah.trim() || 'UjianAman',
          logo_url: logoUrl || null,
          ambang_batas_pelanggaran: Math.max(1, ambangBatas),
          wajib_kamera_opsional: kameraDefault,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1);
      if (error) throw error;
      await refreshSettings();
      setNotice('Pengaturan sistem berhasil disimpan.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const openPhotoProof = async (path: string) => {
    if (!supabase) return;
    const { data } = await supabase.storage.from('proctoring-photos').createSignedUrl(path, 120);
    if (data?.signedUrl) {
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Log Keamanan & Pengaturan Sistem
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Audit seluruh pelanggaran ujian, log aktivitas akun, serta identitas sekolah.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'violations', label: 'Log Pelanggaran' },
              { id: 'activity', label: 'Log Aktivitas' },
              { id: 'settings', label: 'Pengaturan Sistem' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'violations' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Siswa</th>
                <th className="px-4 py-3">Ujian</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Detail</th>
                <th className="px-4 py-3 text-right">Durasi / Bukti</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {violations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada catatan pelanggaran.
                  </td>
                </tr>
              ) : (
                violations.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                      {new Date(v.created_at).toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {v.sesi_ujian?.siswa?.nama_lengkap} (@{v.sesi_ujian?.siswa?.username})
                    </td>
                    <td className="px-4 py-3 text-xs">{v.sesi_ujian?.ujian?.judul}</td>
                    <td className="px-4 py-3 font-mono text-xs text-amber-700 dark:text-amber-400">
                      {v.jenis}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {v.detail || '-'}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-mono tabular-nums">
                      {v.durasi_detik > 0 ? `${v.durasi_detik} dtk` : '-'}
                      {v.bukti_foto_url && (
                        <button
                          type="button"
                          onClick={() => void openPhotoProof(v.bukti_foto_url!)}
                          className="ml-2 text-blue-700 hover:underline dark:text-blue-400"
                        >
                          Lihat Foto
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'activity' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Pengguna</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-4 py-3">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {activities.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    Belum ada catatan aktivitas.
                  </td>
                </tr>
              ) : (
                activities.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                      {new Date(a.created_at).toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {a.user?.nama_lengkap || 'Sistem'} (@{a.user?.username || '-'})
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{a.aksi}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {a.target || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-xl space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          {notice && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              {notice}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Nama Sekolah / Lembaga
            </label>
            <input
              type="text"
              required
              value={namaSekolah}
              onChange={(e) => setNamaSekolah(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Logo Sekolah
            </label>
            <div className="mt-2 flex items-center gap-4">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt="Logo sekolah"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
                />
              )}
              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">
                <ImagePlus className="h-4 w-4" /> Unggah Logo Baru
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Ambang Batas Pelanggaran Default (Kunci Otomatis)
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={ambangBatas}
              onChange={(e) => setAmbangBatas(Number(e.target.value) || 3)}
              className="mt-1.5 w-40 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={kameraDefault}
              onChange={(e) => setKameraDefault(e.target.checked)}
              className="h-4 w-4 accent-blue-700"
            />
            <span>Aktifkan foto kamera berkala secara default pada ujian baru</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4" /> {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </form>
      )}
    </div>
  );
};
