import { supabase } from './supabase';
import type { ExamQuestionPayload, JawabanPayload, UserRole } from '../types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Koneksi Supabase belum dikonfigurasi pada environment.');
  }
  return supabase;
}

export async function startOrResumeExam(ujianId: string) {
  const client = requireClient();
  const { data, error } = await client.rpc('start_or_resume_exam', {
    p_ujian_id: ujianId,
  });
  if (error) throw new Error(error.message);
  return data as {
    sesi_id: string;
    status: 'berlangsung' | 'terkunci' | 'selesai' | 'diskualifikasi';
    total_soal: number;
    sisa_detik: number;
    nilai?: number | null;
    batas_pelanggaran?: number;
    wajib_kamera?: boolean;
  };
}

export async function fetchExamQuestion(sesiId: string, index: number): Promise<ExamQuestionPayload> {
  const client = requireClient();

  // Prioritaskan Edge Function jika sudah dideploy, fallback ke RPC server-side yang sama amannya
  try {
    const { data: fnData, error: fnError } = await client.functions.invoke('get-exam-question', {
      body: { sesi_id: sesiId, index },
    });
    if (!fnError && fnData && !fnData.error) {
      return fnData as ExamQuestionPayload;
    }
  } catch {
    // Fallback ke PostgreSQL RPC SECURITY DEFINER
  }

  const { data, error } = await client.rpc('get_exam_question', {
    p_sesi_id: sesiId,
    p_index: index,
  });
  if (error) throw new Error(error.message);
  return data as ExamQuestionPayload;
}

export async function saveExamAnswer(
  sesiId: string,
  soalId: string,
  jawaban: JawabanPayload,
  ragu: boolean
) {
  const client = requireClient();
  const { data, error } = await client.rpc('save_exam_answer', {
    p_sesi_id: sesiId,
    p_soal_id: soalId,
    p_jawaban: jawaban,
    p_ragu: ragu,
  });
  if (error) throw new Error(error.message);
  return data as { saved: boolean; status?: string; sisa_detik?: number };
}

export async function recordExamViolation(
  sesiId: string,
  jenis: string,
  detail: string,
  durasiDetik = 0,
  buktiFotoUrl: string | null = null
) {
  const client = requireClient();
  const { data, error } = await client.rpc('record_violation', {
    p_sesi_id: sesiId,
    p_jenis: jenis,
    p_detail: detail,
    p_durasi_detik: durasiDetik,
    p_bukti_foto_url: buktiFotoUrl,
  });
  if (error) throw new Error(error.message);
  return data as {
    status: string;
    violation_count: number;
    batas_pelanggaran: number;
  };
}

export async function submitAndGradeExam(sesiId: string) {
  const client = requireClient();

  try {
    const { data: fnData, error: fnError } = await client.functions.invoke('grade-exam', {
      body: { sesi_id: sesiId },
    });
    if (!fnError && fnData && !fnData.error) {
      return fnData as { status: string; nilai: number | null; tampilkan_hasil: boolean };
    }
  } catch {
    // Fallback ke RPC server-side
  }

  const { data, error } = await client.rpc('submit_and_grade_exam', {
    p_sesi_id: sesiId,
  });
  if (error) throw new Error(error.message);
  return data as { status: string; nilai: number | null; tampilkan_hasil: boolean };
}

export async function adminSessionAction(
  sesiId: string,
  action: 'unlock' | 'add_time' | 'force_finish' | 'disqualify' | 'reset_attempt' | 'reset_login',
  extraMinutes = 0
) {
  const client = requireClient();
  const { data, error } = await client.rpc('admin_session_action', {
    p_sesi_id: sesiId,
    p_action: action,
    p_extra_minutes: extraMinutes,
  });
  if (error) throw new Error(error.message);
  return data;
}

export interface ManageUserPayload {
  username: string;
  password: string;
  nama_lengkap: string;
  role: UserRole;
  kelas_id?: string | null;
  aktif?: boolean;
}

export async function invokeManageUser(body: Record<string, unknown>) {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('manage-user', { body });
  if (error) {
    throw new Error(
      `Gagal memanggil Edge Function manage-user (${error.message}). Pastikan Edge Function sudah dideploy ke Supabase.`
    );
  }
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
  return data;
}
