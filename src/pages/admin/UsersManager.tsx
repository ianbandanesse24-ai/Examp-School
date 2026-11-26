import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  KeyRound,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { invokeManageUser } from '../../lib/examApi';
import {
  downloadUserTemplateExcel,
  parseUserSpreadsheet,
  type ParsedUserRow,
} from '../../lib/importExport';
import type { Kelas, Profile, UserRole } from '../../types/database';

export const UsersManager: React.FC = () => {
  const [users, setUsers] = useState<Profile[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Modal tambah/ubah
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [role, setRole] = useState<UserRole>('siswa');
  const [kelasId, setKelasId] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal impor massal
  const [importOpen, setImportOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedUserRow[]>([]);
  const [importing, setImporting] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      const [{ data: pData }, { data: kData }] = await Promise.all([
        supabase
          .from('profiles')
          .select('*, kelas:kelas_id(id, nama, tingkat, jurusan, created_at)')
          .order('created_at', { ascending: false }),
        supabase.from('kelas').select('*').order('nama'),
      ]);
      setUsers((pData as Profile[]) || []);
      setKelasList((kData as Kelas[]) || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingUser(null);
    setUsername('');
    setPassword('');
    setNamaLengkap('');
    setRole('siswa');
    setKelasId('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (u: Profile) => {
    setEditingUser(u);
    setUsername(u.username);
    setPassword('');
    setNamaLengkap(u.nama_lengkap);
    setRole(u.role);
    setKelasId(u.kelas_id || '');
    setError('');
    setModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (editingUser) {
        await invokeManageUser({
          action: 'update',
          id: editingUser.id,
          nama_lengkap: namaLengkap.trim(),
          role,
          kelas_id: role === 'siswa' ? kelasId || null : null,
          new_password: password.trim() ? password.trim() : undefined,
        });
        setNotice(`Akun @${editingUser.username} berhasil diperbarui.`);
      } else {
        await invokeManageUser({
          action: 'create',
          user: {
            username: username.trim().toLowerCase(),
            password,
            nama_lengkap: namaLengkap.trim(),
            role,
            kelas_id: role === 'siswa' ? kelasId || null : null,
            aktif: true,
          },
        });
        setNotice(`Akun @${username.trim().toLowerCase()} berhasil dibuat.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan akun.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: Profile) => {
    setError('');
    try {
      await invokeManageUser({
        action: 'update',
        id: u.id,
        aktif: !u.aktif,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status aktif.');
    }
  };

  const handleDeleteUser = async (u: Profile) => {
    setError('');
    try {
      await invokeManageUser({ action: 'delete', id: u.id });
      setNotice(`Akun @${u.username} dihapus.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus akun.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rows = await parseUserSpreadsheet(file);
    setParsedRows(rows);
  };

  const handleCommitImport = async () => {
    const valid = parsedRows.filter((r) => r.valid);
    if (valid.length === 0) return;
    setImporting(true);
    setError('');
    try {
      const mapped = valid.map((r) => {
        const matchedKelas = kelasList.find(
          (k) => k.nama.toLowerCase() === r.kelas_nama.toLowerCase()
        );
        return {
          username: r.username,
          password: r.password,
          nama_lengkap: r.nama_lengkap,
          role: r.role,
          kelas_id: r.role === 'siswa' ? matchedKelas?.id || null : null,
        };
      });

      const res = (await invokeManageUser({
        action: 'bulk_create',
        users: mapped,
      })) as { results?: Array<{ username: string; ok: boolean; error?: string }> };

      const okCount = (res.results || []).filter((x) => x.ok).length;
      setNotice(`Impor selesai: ${okCount} dari ${valid.length} akun berhasil dibuat.`);
      setParsedRows([]);
      setImportOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengimpor pengguna.');
    } finally {
      setImporting(false);
    }
  };

  const filtered = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.username.toLowerCase().includes(q) ||
      u.nama_lengkap.toLowerCase().includes(q) ||
      (u.kelas?.nama || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Manajemen Pengguna
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Kelola akun Admin, Guru, dan Siswa serta impor massal via Excel atau CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4" /> Impor Massal
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" /> Tambah Pengguna
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari username, nama, atau kelas..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm dark:border-slate-800 dark:bg-slate-900"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(['all', 'siswa', 'guru', 'admin'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold capitalize transition ${
                roleFilter === r
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {r === 'all' ? 'Semua' : r}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Username</th>
              <th className="px-4 py-3">Nama Lengkap</th>
              <th className="px-4 py-3">Peran</th>
              <th className="px-4 py-3">Kelas</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Memuat daftar pengguna...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Tidak ada data pengguna yang cocok.
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {u.username}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    {u.nama_lengkap}
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-600 dark:text-slate-300">
                    {u.role}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {u.kelas?.nama || '-'}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {u.aktif ? (
                      <span className="text-emerald-700 dark:text-emerald-400">Aktif</span>
                    ) : (
                      <span className="text-red-600 dark:text-red-400">Nonaktif</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        title="Ubah / Reset Password"
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(u)}
                        title={u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {u.aktif ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteUser(u)}
                        title="Hapus Pengguna"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Ubah Pengguna */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingUser ? `Ubah Akun @${editingUser.username}` : 'Tambah Pengguna Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-4 space-y-4">
              {!editingUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Username (huruf kecil, angka, titik/strip)
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="contoh: budi.2026"
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={namaLengkap}
                  onChange={(e) => setNamaLengkap(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Peran
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="siswa">Siswa</option>
                    <option value="guru">Guru</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                {role === 'siswa' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Kelas
                    </label>
                    <select
                      value={kelasId}
                      onChange={(e) => setKelasId(e.target.value)}
                      className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">-- Pilih Kelas --</option>
                      {kelasList.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {editingUser ? 'Reset Password Baru (kosongkan jika tidak diubah)' : 'Password'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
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
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Impor Massal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Impor Massal Siswa & Guru
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <button
                type="button"
                onClick={downloadUserTemplateExcel}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <Download className="h-4 w-4" /> Unduh Template Excel (.xlsx)
              </button>

              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportFile}
                className="block w-full rounded-xl border border-slate-300 p-2.5 text-sm dark:border-slate-700"
              />

              {parsedRows.length > 0 && (
                <div className="max-h-64 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950">
                      <tr>
                        <th className="px-3 py-2">Username</th>
                        <th className="px-3 py-2">Nama</th>
                        <th className="px-3 py-2">Peran</th>
                        <th className="px-3 py-2">Kelas</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {parsedRows.map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 font-mono">{r.username}</td>
                          <td className="px-3 py-2">{r.nama_lengkap}</td>
                          <td className="px-3 py-2">{r.role}</td>
                          <td className="px-3 py-2">{r.kelas_nama || '-'}</td>
                          <td className="px-3 py-2">
                            {r.valid ? (
                              <span className="text-emerald-600 font-semibold">Valid</span>
                            ) : (
                              <span className="text-red-600 font-semibold">{r.error}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={importing || parsedRows.filter((r) => r.valid).length === 0}
                  onClick={() => void handleCommitImport()}
                  className="min-h-[44px] rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {importing ? 'Mengimpor...' : 'Jalankan Impor'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
