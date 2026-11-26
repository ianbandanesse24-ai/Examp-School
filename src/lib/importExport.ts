import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  KunciJawabanPayload,
  PilihanItem,
  TingkatKesulitan,
  TipeSoal,
  UserRole,
} from '../types/database';

export interface ParsedUserRow {
  username: string;
  password: string;
  nama_lengkap: string;
  role: UserRole;
  kelas_nama: string;
  valid: boolean;
  error?: string;
}

export interface ParsedQuestionRow {
  tipe: TipeSoal;
  teks: string;
  pilihan: PilihanItem[] | null;
  kunci: KunciJawabanPayload;
  bobot: number;
  tingkat_kesulitan: TingkatKesulitan;
  valid: boolean;
  error?: string;
}

export function downloadUserTemplateExcel() {
  const rows = [
    {
      username: 'budi.siswa01',
      password: 'Password123!',
      nama_lengkap: 'Budi Santoso',
      role: 'siswa',
      kelas: 'XII IPA 1',
    },
    {
      username: 'siti.guru01',
      password: 'Password123!',
      nama_lengkap: 'Siti Aminah, S.Pd.',
      role: 'guru',
      kelas: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Pengguna');
  XLSX.writeFile(wb, 'Template_Impor_Pengguna_UjianAman.xlsx');
}

export async function parseUserSpreadsheet(file: File): Promise<ParsedUserRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  return rawRows.map((row) => {
    const username = String(row.username || row.Username || '').trim().toLowerCase();
    const password = String(row.password || row.Password || '').trim();
    const nama_lengkap = String(row.nama_lengkap || row.Nama || row['Nama Lengkap'] || '').trim();
    const roleRaw = String(row.role || row.Peran || 'siswa').trim().toLowerCase();
    const kelas_nama = String(row.kelas || row.Kelas || '').trim();

    const role: UserRole =
      roleRaw === 'admin' || roleRaw === 'guru' || roleRaw === 'siswa' ? roleRaw : 'siswa';

    let error = '';
    if (!username || username.length < 3) error = 'Username minimal 3 karakter';
    else if (!password || password.length < 6) error = 'Password minimal 6 karakter';
    else if (!nama_lengkap) error = 'Nama lengkap wajib diisi';

    return {
      username,
      password,
      nama_lengkap,
      role,
      kelas_nama,
      valid: !error,
      error: error || undefined,
    };
  });
}

export function downloadQuestionTemplateExcel() {
  const rows = [
    {
      tipe: 'pg',
      teks: 'Berapakah hasil dari $2x + 6 = 14$ untuk nilai $x$?',
      opsi_a: '2',
      opsi_b: '4',
      opsi_c: '6',
      opsi_d: '8',
      opsi_e: '',
      kunci: 'B',
      bobot: 2,
      tingkat_kesulitan: 'mudah',
    },
    {
      tipe: 'pg_kompleks',
      teks: 'Pilih dua bilangan prima di bawah ini:',
      opsi_a: '2',
      opsi_b: '4',
      opsi_c: '5',
      opsi_d: '9',
      opsi_e: '',
      kunci: 'A,C',
      bobot: 3,
      tingkat_kesulitan: 'sedang',
    },
    {
      tipe: 'benar_salah',
      teks: 'Air mendidih pada suhu 100 derajat Celsius di tekanan 1 atm.',
      opsi_a: '',
      opsi_b: '',
      opsi_c: '',
      opsi_d: '',
      opsi_e: '',
      kunci: 'B',
      bobot: 1,
      tingkat_kesulitan: 'mudah',
    },
    {
      tipe: 'isian_singkat',
      teks: 'Ibu kota negara Indonesia saat ini adalah ...',
      opsi_a: '',
      opsi_b: '',
      opsi_c: '',
      opsi_d: '',
      opsi_e: '',
      kunci: 'Jakarta|DKI Jakarta',
      bobot: 2,
      tingkat_kesulitan: 'mudah',
    },
    {
      tipe: 'esai',
      teks: 'Jelaskan secara singkat proses fotosintesis pada tumbuhan hijau!',
      opsi_a: '',
      opsi_b: '',
      opsi_c: '',
      opsi_d: '',
      opsi_e: '',
      kunci: 'Klorofil menyerap cahaya matahari mengubah CO2 dan H2O menjadi glukosa dan O2.',
      bobot: 5,
      tingkat_kesulitan: 'sulit',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Soal');
  XLSX.writeFile(wb, 'Template_Impor_Soal_UjianAman.xlsx');
}

export function downloadQuestionTemplateCSV() {
  const csv = [
    'tipe,teks,opsi_a,opsi_b,opsi_c,opsi_d,opsi_e,kunci,bobot,tingkat_kesulitan',
    'pg,"Hasil dari 15 + 25 adalah...",30,35,40,45,,C,2,mudah',
    'benar_salah,"Matahari terbit dari arah barat.",,,,,,S,1,mudah',
    'isian_singkat,"Lambang kimia air adalah...",,,,,,H2O|h2o,2,mudah',
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Template_Impor_Soal_UjianAman.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseQuestionSpreadsheet(file: File): Promise<ParsedQuestionRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  return rawRows.map((row) => {
    const tipeRaw = String(row.tipe || 'pg').trim().toLowerCase() as TipeSoal;
    const validTipe: TipeSoal[] = ['pg', 'pg_kompleks', 'benar_salah', 'isian_singkat', 'esai'];
    const tipe: TipeSoal = validTipe.includes(tipeRaw) ? tipeRaw : 'pg';

    const teks = String(row.teks || row.soal || '').trim();
    const bobot = Math.max(0.5, Number(row.bobot || 1) || 1);
    const diffRaw = String(row.tingkat_kesulitan || 'sedang').trim().toLowerCase();
    const tingkat_kesulitan: TingkatKesulitan =
      diffRaw === 'mudah' || diffRaw === 'sulit' ? diffRaw : 'sedang';

    const kunciRaw = String(row.kunci || '').trim();
    let pilihan: PilihanItem[] | null = null;
    let kunci: KunciJawabanPayload = {};
    let error = '';

    if (!teks) error = 'Teks soal kosong';

    if (tipe === 'pg' || tipe === 'pg_kompleks') {
      const opts: PilihanItem[] = [];
      (['A', 'B', 'C', 'D', 'E'] as const).forEach((letter) => {
        const val = String(row[`opsi_${letter.toLowerCase()}`] || '').trim();
        if (val) opts.push({ id: letter, teks: val });
      });
      if (opts.length < 2) error = error || 'Minimal 2 pilihan jawaban (opsi_a, opsi_b)';
      pilihan = opts;

      if (tipe === 'pg') {
        const c = kunciRaw.toUpperCase();
        if (!opts.some((o) => o.id === c)) error = error || 'Kunci PG tidak sesuai opsi tersedia';
        kunci = { correct: c };
      } else {
        const list = kunciRaw
          .split(/[,;|]/)
          .map((x) => x.trim().toUpperCase())
          .filter(Boolean);
        if (list.length === 0) error = error || 'Kunci PG Kompleks wajib diisi (contoh: A,C)';
        kunci = { correct_list: list };
      }
    } else if (tipe === 'benar_salah') {
      pilihan = [
        { id: 'B', teks: 'Benar' },
        { id: 'S', teks: 'Salah' },
      ];
      const upper = kunciRaw.toUpperCase();
      const normalized = upper.startsWith('B') ? 'B' : upper.startsWith('S') ? 'S' : '';
      if (!normalized) error = error || 'Kunci Benar/Salah harus B atau S';
      kunci = { correct: normalized || 'B' };
    } else if (tipe === 'isian_singkat') {
      const accepted = kunciRaw
        .split('|')
        .map((x) => x.trim())
        .filter(Boolean);
      if (accepted.length === 0) error = error || 'Kunci isian singkat wajib diisi';
      kunci = { accepted };
    } else if (tipe === 'esai') {
      kunci = { rubrik: kunciRaw || 'Penilaian manual oleh guru' };
    }

    return {
      tipe,
      teks,
      pilihan,
      kunci,
      bobot,
      tingkat_kesulitan,
      valid: !error,
      error: error || undefined,
    };
  });
}

export async function parseQuestionWordDocx(file: File): Promise<ParsedQuestionRow[]> {
  const buffer = await file.arrayBuffer();
  const { value: rawText } = await mammoth.extractRawText({ arrayBuffer: buffer });

  // Format blok Word dipisah baris "---" atau baris kosong ganda dengan label TIPE:/SOAL:/A./KUNCI:
  const blocks = rawText
    .split(/\n\s*---+\s*\n/g)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    let tipe: TipeSoal = 'pg';
    let teks = '';
    const opts: PilihanItem[] = [];
    let kunciRaw = '';
    let bobot = 1;
    let tingkat_kesulitan: TingkatKesulitan = 'sedang';

    for (const line of lines) {
      if (/^TIPE\s*:/i.test(line)) {
        const val = line.split(':').slice(1).join(':').trim().toLowerCase() as TipeSoal;
        if (['pg', 'pg_kompleks', 'benar_salah', 'isian_singkat', 'esai'].includes(val)) {
          tipe = val;
        }
      } else if (/^SOAL\s*:/i.test(line)) {
        teks = line.replace(/^SOAL\s*:/i, '').trim();
      } else if (/^[A-E][\.\)]\s+/i.test(line)) {
        const id = line[0].toUpperCase();
        const optText = line.replace(/^[A-E][\.\)]\s+/i, '').trim();
        opts.push({ id, teks: optText });
      } else if (/^KUNCI\s*:/i.test(line)) {
        kunciRaw = line.replace(/^KUNCI\s*:/i, '').trim();
      } else if (/^BOBOT\s*:/i.test(line)) {
        bobot = Math.max(0.5, Number(line.replace(/^BOBOT\s*:/i, '').trim()) || 1);
      } else if (/^KESULITAN\s*:/i.test(line)) {
        const k = line.replace(/^KESULITAN\s*:/i, '').trim().toLowerCase();
        if (k === 'mudah' || k === 'sulit') tingkat_kesulitan = k;
      } else if (!teks) {
        teks = line;
      }
    }

    let pilihan: PilihanItem[] | null = null;
    let kunci: KunciJawabanPayload = {};
    let error = '';

    if (!teks) error = 'Teks soal tidak ditemukan (gunakan awalan SOAL:)';

    if (tipe === 'pg' || tipe === 'pg_kompleks') {
      pilihan = opts;
      if (opts.length < 2) error = error || 'Minimal 2 pilihan A. / B.';
      if (tipe === 'pg') kunci = { correct: kunciRaw.toUpperCase() };
      else
        kunci = {
          correct_list: kunciRaw
            .split(/[,;|]/)
            .map((x) => x.trim().toUpperCase())
            .filter(Boolean),
        };
    } else if (tipe === 'benar_salah') {
      pilihan = [
        { id: 'B', teks: 'Benar' },
        { id: 'S', teks: 'Salah' },
      ];
      kunci = { correct: kunciRaw.toUpperCase().startsWith('S') ? 'S' : 'B' };
    } else if (tipe === 'isian_singkat') {
      kunci = {
        accepted: kunciRaw
          .split('|')
          .map((x) => x.trim())
          .filter(Boolean),
      };
    } else {
      kunci = { rubrik: kunciRaw || 'Penilaian manual guru' };
    }

    return {
      tipe,
      teks,
      pilihan,
      kunci,
      bobot,
      tingkat_kesulitan,
      valid: !error,
      error: error || undefined,
    };
  });
}

export interface ExportResultRow {
  username: string;
  nama_lengkap: string;
  kelas: string;
  status: string;
  nilai: number;
  kkm: number;
  keterangan: string;
  selesai_at: string;
}

export function exportResultsToExcel(examTitle: string, rows: ExportResultRow[]) {
  const sheetData = rows.map((r, idx) => ({
    No: idx + 1,
    Username: r.username,
    'Nama Lengkap': r.nama_lengkap,
    Kelas: r.kelas,
    Status: r.status,
    Nilai: r.nilai,
    KKM: r.kkm,
    Keterangan: r.keterangan,
    'Waktu Selesai': r.selesai_at,
  }));
  const ws = XLSX.utils.json_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Nilai');
  const safeName = examTitle.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Hasil_${safeName}.xlsx`);
}

export function exportResultsToPDF(
  schoolName: string,
  examTitle: string,
  rows: ExportResultRow[]
) {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text(schoolName || 'UjianAman', 14, 16);
  doc.setFontSize(11);
  doc.text(`Rekap Hasil Ujian: ${examTitle}`, 14, 23);
  doc.setFontSize(9);
  doc.text(`Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 29);

  autoTable(doc, {
    startY: 34,
    head: [['No', 'Username', 'Nama Lengkap', 'Kelas', 'Status', 'Nilai', 'Keterangan']],
    body: rows.map((r, i) => [
      String(i + 1),
      r.username,
      r.nama_lengkap,
      r.kelas,
      r.status,
      String(r.nilai),
      r.keterangan,
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [29, 78, 216] },
  });

  const safeName = examTitle.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Hasil_${safeName}.pdf`);
}
