import React from 'react';
import { BookOpen, X } from 'lucide-react';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const SetupGuideModal: React.FC<SetupGuideModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Panduan Setup Supabase & Akun Admin Pertama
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

        <div className="mt-5 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <section>
            <h4 className="font-bold text-slate-900 dark:text-white">1. Jalankan Skema SQL & RLS</h4>
            <p className="mt-1">
              Buka dashboard proyek Supabase Anda lalu masuk ke menu <strong>SQL Editor</strong>.
              Salin dan jalankan seluruh isi berkas <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">supabase/schema.sql</code>.
            </p>
          </section>

          <section>
            <h4 className="font-bold text-slate-900 dark:text-white">2. Konfigurasi Supabase Auth</h4>
            <p className="mt-1">
              Pada <strong>Authentication &gt; Providers &gt; Email</strong>, matikan opsi <em>Confirm email</em>.
              Pada <strong>Authentication &gt; Settings</strong>, matikan <em>Allow new users to sign up</em> agar akun hanya dibuat oleh Admin.
            </p>
          </section>

          <section>
            <h4 className="font-bold text-slate-900 dark:text-white">3. Buat Akun Admin Pertama</h4>
            <p className="mt-1">
              Buka <strong>Authentication &gt; Users &gt; Add User</strong>, isi email internal{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">admin@ujian.local</code> dan password pilihan Anda, lalu salin UID pengguna tersebut ke SQL Editor:
            </p>
            <pre className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
{`insert into public.profiles (id, username, nama_lengkap, role, aktif)
values ('UID_USER_ADMIN', 'admin', 'Administrator Utama', 'admin', true);`}
            </pre>
          </section>

          <section>
            <h4 className="font-bold text-slate-900 dark:text-white">4. Deploy Edge Functions</h4>
            <pre className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
{`supabase functions deploy manage-user
supabase functions deploy get-exam-question
supabase functions deploy grade-exam`}
            </pre>
          </section>

          <section>
            <h4 className="font-bold text-slate-900 dark:text-white">5. Atur Environment Variables</h4>
            <p className="mt-1">
              Tambahkan <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">VITE_SUPABASE_URL</code> dan{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">VITE_SUPABASE_ANON_KEY</code> pada panel Secrets / Environment Variables, lalu muat ulang aplikasi.
            </p>
          </section>
        </div>

        <div className="mt-6 flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
};
