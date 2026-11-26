export type UserRole = 'admin' | 'guru' | 'siswa';

export type TipeSoal = 'pg' | 'pg_kompleks' | 'benar_salah' | 'isian_singkat' | 'esai';

export type TingkatKesulitan = 'mudah' | 'sedang' | 'sulit';

export type StatusSesi = 'berlangsung' | 'terkunci' | 'selesai' | 'diskualifikasi';

export interface PengaturanSistem {
  id: number;
  nama_sekolah: string;
  logo_url: string | null;
  ambang_batas_pelanggaran: number;
  wajib_kamera_opsional: boolean;
  updated_at: string;
}

export interface Kelas {
  id: string;
  nama: string;
  tingkat: string;
  jurusan: string;
  created_at: string;
}

export interface Profile {
  id: string;
  username: string;
  nama_lengkap: string;
  role: UserRole;
  kelas_id: string | null;
  aktif: boolean;
  session_token: string | null;
  last_seen_at: string | null;
  created_at: string;
  kelas?: Kelas | null;
}

export interface MataPelajaran {
  id: string;
  kode: string;
  nama: string;
  created_at: string;
}

export interface GuruMapel {
  id: string;
  guru_id: string;
  mapel_id: string;
  guru?: Profile;
  mata_pelajaran?: MataPelajaran;
}

export interface BankSoal {
  id: string;
  judul: string;
  mapel_id: string;
  deskripsi: string | null;
  pembuat_id: string;
  created_at: string;
  mata_pelajaran?: MataPelajaran;
  pembuat?: Profile;
}

export interface PilihanItem {
  id: string;
  teks: string;
}

export interface KunciJawabanPayload {
  correct?: string;
  correct_list?: string[];
  accepted?: string[];
  rubrik?: string;
}

export interface Soal {
  id: string;
  bank_soal_id: string;
  tipe: TipeSoal;
  teks: string;
  gambar_url: string | null;
  pilihan: PilihanItem[] | null;
  bobot: number;
  tingkat_kesulitan: TingkatKesulitan;
  pembuat_id: string;
  created_at: string;
  kunci_jawaban?: {
    soal_id: string;
    kunci: KunciJawabanPayload;
    catatan_penilaian?: string | null;
  } | null;
}

export interface Ujian {
  id: string;
  judul: string;
  mapel_id: string;
  mulai: string;
  selesai: string;
  durasi_menit: number;
  acak_soal: boolean;
  acak_pilihan: boolean;
  kkm: number;
  batas_pelanggaran: number;
  tampilkan_hasil: boolean;
  wajib_kamera: boolean;
  dibuat_oleh: string | null;
  created_at: string;
  mata_pelajaran?: MataPelajaran;
  ujian_kelas?: Array<{ kelas_id: string; kelas?: Kelas }>;
}

export interface SesiUjian {
  id: string;
  ujian_id: string;
  siswa_id: string;
  mulai_at: string;
  selesai_at: string | null;
  status: StatusSesi;
  sisa_waktu: number;
  tambahan_waktu_menit: number;
  nilai: number | null;
  urutan_soal: Array<{ soal_id: string; pilihan_order?: string[] | null }>;
  last_heartbeat: string | null;
  siswa?: Profile;
  ujian?: Ujian;
}

export interface JawabanPayload {
  selected?: string;
  selected_list?: string[];
  text?: string;
}

export interface ExamQuestionPayload {
  locked?: boolean;
  finished?: boolean;
  status?: StatusSesi;
  index?: number;
  total_soal?: number;
  sisa_detik?: number;
  soal?: {
    id: string;
    tipe: TipeSoal;
    teks: string;
    gambar_url: string | null;
    pilihan: PilihanItem[] | null;
    bobot: number;
  };
  jawaban_tersimpan?: JawabanPayload;
  ragu?: boolean;
  navigasi?: Array<{
    index: number;
    soal_id: string;
    terjawab: boolean;
    ragu: boolean;
  }>;
}

export interface Violation {
  id: string;
  sesi_id: string;
  jenis: string;
  detail: string | null;
  durasi_detik: number;
  bukti_foto_url: string | null;
  created_at: string;
  sesi_ujian?: {
    ujian_id: string;
    siswa?: Profile;
    ujian?: { judul: string };
  };
}

export interface ActivityLog {
  id: string;
  user_id: string | null;
  aksi: string;
  target: string | null;
  detail: Record<string, unknown> | null;
  created_at: string;
  user?: { username: string; nama_lengkap: string; role: string } | null;
}

export interface ItemAnalysisRow {
  urutan: number;
  soal_id: string;
  tipe: TipeSoal;
  cuplikan_teks: string;
  bobot: number;
  tingkat_kesulitan: TingkatKesulitan;
  total_peserta: number;
  jumlah_benar: number;
  indeks_kesukaran: number;
}
