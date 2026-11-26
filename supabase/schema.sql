-- ============================================================================
-- UjianAman — Skema Database PostgreSQL, RLS, RPC, Storage & Realtime
-- Jalankan seluruh skrip ini di Supabase SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABEL UTAMA
-- ----------------------------------------------------------------------------

create table if not exists public.pengaturan_sistem (
  id int primary key default 1 check (id = 1),
  nama_sekolah text not null default 'SMA Negeri 1 Nusantara',
  logo_url text,
  ambang_batas_pelanggaran int not null default 3 check (ambang_batas_pelanggaran >= 1),
  wajib_kamera_opsional boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.pengaturan_sistem (id, nama_sekolah, ambang_batas_pelanggaran)
values (1, 'SMA Negeri 1 Nusantara', 3)
on conflict (id) do nothing;

create table if not exists public.kelas (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,
  tingkat text not null default 'X',
  jurusan text not null default 'Umum',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  nama_lengkap text not null,
  role text not null check (role in ('admin', 'guru', 'siswa')),
  kelas_id uuid references public.kelas(id) on delete set null,
  aktif boolean not null default true,
  session_token text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.mata_pelajaran (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  nama text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.guru_mapel (
  id uuid primary key default gen_random_uuid(),
  guru_id uuid not null references public.profiles(id) on delete cascade,
  mapel_id uuid not null references public.mata_pelajaran(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (guru_id, mapel_id)
);

create table if not exists public.bank_soal (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  mapel_id uuid not null references public.mata_pelajaran(id) on delete cascade,
  deskripsi text,
  pembuat_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.soal (
  id uuid primary key default gen_random_uuid(),
  bank_soal_id uuid not null references public.bank_soal(id) on delete cascade,
  tipe text not null check (tipe in ('pg', 'pg_kompleks', 'benar_salah', 'isian_singkat', 'esai')),
  teks text not null,
  gambar_url text,
  pilihan jsonb, -- Array of {"id":"A","teks":"..."} untuk pg/pg_kompleks/benar_salah
  bobot numeric(6,2) not null default 1 check (bobot > 0),
  tingkat_kesulitan text not null default 'sedang' check (tingkat_kesulitan in ('mudah', 'sedang', 'sulit')),
  pembuat_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Dipisah dari tabel soal agar siswa tidak pernah dapat membaca kunci jawaban
create table if not exists public.kunci_jawaban (
  soal_id uuid primary key references public.soal(id) on delete cascade,
  kunci jsonb not null,
  -- Format:
  -- pg / benar_salah: {"correct": "A"}
  -- pg_kompleks: {"correct_list": ["A", "C"]}
  -- isian_singkat: {"accepted": ["jakarta", "dki jakarta"]}
  -- esai: {"rubrik": "Kata kunci penilaian..."}
  catatan_penilaian text,
  updated_at timestamptz not null default now()
);

create table if not exists public.ujian (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  mapel_id uuid not null references public.mata_pelajaran(id) on delete restrict,
  mulai timestamptz not null,
  selesai timestamptz not null,
  durasi_menit int not null check (durasi_menit > 0),
  acak_soal boolean not null default true,
  acak_pilihan boolean not null default true,
  kkm numeric(5,2) not null default 75 check (kkm >= 0 and kkm <= 100),
  batas_pelanggaran int not null default 3 check (batas_pelanggaran >= 1),
  tampilkan_hasil boolean not null default true,
  wajib_kamera boolean not null default false,
  dibuat_oleh uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (selesai > mulai)
);

create table if not exists public.ujian_kelas (
  ujian_id uuid not null references public.ujian(id) on delete cascade,
  kelas_id uuid not null references public.kelas(id) on delete cascade,
  primary key (ujian_id, kelas_id)
);

create table if not exists public.ujian_soal (
  ujian_id uuid not null references public.ujian(id) on delete cascade,
  soal_id uuid not null references public.soal(id) on delete cascade,
  urutan int not null default 1,
  primary key (ujian_id, soal_id)
);

create table if not exists public.sesi_ujian (
  id uuid primary key default gen_random_uuid(),
  ujian_id uuid not null references public.ujian(id) on delete cascade,
  siswa_id uuid not null references public.profiles(id) on delete cascade,
  mulai_at timestamptz not null default now(),
  selesai_at timestamptz,
  status text not null default 'berlangsung' check (status in ('berlangsung', 'terkunci', 'selesai', 'diskualifikasi')),
  sisa_waktu int not null default 0,
  tambahan_waktu_menit int not null default 0,
  nilai numeric(5,2),
  urutan_soal jsonb not null default '[]'::jsonb,
  last_heartbeat timestamptz default now(),
  unique (ujian_id, siswa_id)
);

create table if not exists public.jawaban (
  sesi_id uuid not null references public.sesi_ujian(id) on delete cascade,
  soal_id uuid not null references public.soal(id) on delete cascade,
  jawaban jsonb not null default '{}'::jsonb,
  ragu boolean not null default false,
  nilai_manual numeric(6,2),
  komentar_guru text,
  updated_at timestamptz not null default now(),
  primary key (sesi_id, soal_id)
);

create table if not exists public.violations (
  id uuid primary key default gen_random_uuid(),
  sesi_id uuid not null references public.sesi_ujian(id) on delete cascade,
  jenis text not null,
  detail text,
  durasi_detik int not null default 0,
  bukti_foto_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  aksi text not null,
  target text,
  detail jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. INDEXES UNTUK PERFORMA
-- ----------------------------------------------------------------------------

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_kelas on public.profiles(kelas_id);
create index if not exists idx_profiles_username on public.profiles(username);
create index if not exists idx_guru_mapel_guru on public.guru_mapel(guru_id);
create index if not exists idx_bank_soal_pembuat on public.bank_soal(pembuat_id);
create index if not exists idx_bank_soal_mapel on public.bank_soal(mapel_id);
create index if not exists idx_soal_bank on public.soal(bank_soal_id);
create index if not exists idx_soal_pembuat on public.soal(pembuat_id);
create index if not exists idx_ujian_waktu on public.ujian(mulai, selesai);
create index if not exists idx_sesi_ujian_ujian on public.sesi_ujian(ujian_id);
create index if not exists idx_sesi_ujian_siswa on public.sesi_ujian(siswa_id);
create index if not exists idx_sesi_ujian_status on public.sesi_ujian(status);
create index if not exists idx_violations_sesi on public.violations(sesi_id);
create index if not exists idx_activity_log_created on public.activity_log(created_at desc);

-- ----------------------------------------------------------------------------
-- 3. FUNGSI PEMBANTU KEAMANAN (ANTI-REKURSI RLS)
-- ----------------------------------------------------------------------------

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_kelas()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select kelas_id from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'admin' and aktif = true from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_guru()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'guru' and aktif = true from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_siswa()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'siswa' and aktif = true from public.profiles where id = auth.uid()), false);
$$;

-- ----------------------------------------------------------------------------
-- 4. AKTIFKAN ROW LEVEL SECURITY (RLS) & POLICIES PER PERAN
-- ----------------------------------------------------------------------------

alter table public.pengaturan_sistem enable row level security;
alter table public.kelas enable row level security;
alter table public.profiles enable row level security;
alter table public.mata_pelajaran enable row level security;
alter table public.guru_mapel enable row level security;
alter table public.bank_soal enable row level security;
alter table public.soal enable row level security;
alter table public.kunci_jawaban enable row level security;
alter table public.ujian enable row level security;
alter table public.ujian_kelas enable row level security;
alter table public.ujian_soal enable row level security;
alter table public.sesi_ujian enable row level security;
alter table public.jawaban enable row level security;
alter table public.violations enable row level security;
alter table public.activity_log enable row level security;

-- pengaturan_sistem
create policy "pengaturan_read_all_auth" on public.pengaturan_sistem
  for select to authenticated, anon using (true);
create policy "pengaturan_admin_write" on public.pengaturan_sistem
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- kelas
create policy "kelas_read_auth" on public.kelas
  for select to authenticated using (true);
create policy "kelas_admin_write" on public.kelas
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- profiles
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "profiles_admin_all" on public.profiles
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- mata_pelajaran
create policy "mapel_read_auth" on public.mata_pelajaran
  for select to authenticated using (true);
create policy "mapel_admin_write" on public.mata_pelajaran
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- guru_mapel
create policy "guru_mapel_select" on public.guru_mapel
  for select to authenticated
  using (public.is_admin() or guru_id = auth.uid());
create policy "guru_mapel_admin_write" on public.guru_mapel
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- bank_soal: Admin penuh, Guru hanya miliknya sendiri
create policy "bank_soal_admin_all" on public.bank_soal
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "bank_soal_guru_own" on public.bank_soal
  for all to authenticated
  using (public.is_guru() and pembuat_id = auth.uid())
  with check (
    public.is_guru()
    and pembuat_id = auth.uid()
    and exists (
      select 1 from public.guru_mapel gm
      where gm.guru_id = auth.uid() and gm.mapel_id = bank_soal.mapel_id
    )
  );

-- soal: Admin penuh, Guru hanya soal miliknya sendiri, SISWA DILARANG SELECT LANGSUNG
create policy "soal_admin_all" on public.soal
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "soal_guru_own" on public.soal
  for all to authenticated
  using (public.is_guru() and pembuat_id = auth.uid())
  with check (
    public.is_guru()
    and pembuat_id = auth.uid()
    and exists (
      select 1 from public.bank_soal bs
      where bs.id = soal.bank_soal_id and bs.pembuat_id = auth.uid()
    )
  );

-- kunci_jawaban: Admin penuh, Guru hanya untuk soal miliknya, SISWA DILARANG TOTAL
create policy "kunci_admin_all" on public.kunci_jawaban
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "kunci_guru_own" on public.kunci_jawaban
  for all to authenticated
  using (
    public.is_guru()
    and exists (
      select 1 from public.soal s
      where s.id = kunci_jawaban.soal_id and s.pembuat_id = auth.uid()
    )
  )
  with check (
    public.is_guru()
    and exists (
      select 1 from public.soal s
      where s.id = kunci_jawaban.soal_id and s.pembuat_id = auth.uid()
    )
  );

-- ujian: Admin penuh, Guru baca read-only, Siswa baca ujian untuk kelasnya
create policy "ujian_admin_all" on public.ujian
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "ujian_guru_read" on public.ujian
  for select to authenticated using (public.is_guru());
create policy "ujian_siswa_assigned" on public.ujian
  for select to authenticated
  using (
    public.is_siswa()
    and exists (
      select 1 from public.ujian_kelas uk
      where uk.ujian_id = ujian.id and uk.kelas_id = public.current_user_kelas()
    )
  );

-- ujian_kelas
create policy "ujian_kelas_admin_all" on public.ujian_kelas
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "ujian_kelas_read_auth" on public.ujian_kelas
  for select to authenticated
  using (public.is_guru() or kelas_id = public.current_user_kelas());

-- ujian_soal: Siswa tidak boleh membaca daftar semua soal ujian sekaligus
create policy "ujian_soal_admin_all" on public.ujian_soal
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- sesi_ujian: Admin penuh, Siswa hanya lihat miliknya sendiri (mutasi lewat RPC)
create policy "sesi_admin_all" on public.sesi_ujian
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sesi_siswa_own_read" on public.sesi_ujian
  for select to authenticated
  using (public.is_siswa() and siswa_id = auth.uid());
create policy "sesi_guru_read_own_essays" on public.sesi_ujian
  for select to authenticated
  using (
    public.is_guru()
    and exists (
      select 1 from public.ujian_soal us
      join public.soal s on s.id = us.soal_id
      where us.ujian_id = sesi_ujian.ujian_id and s.pembuat_id = auth.uid()
    )
  );

-- jawaban: Admin penuh, Guru baca & nilai esai untuk soal miliknya, Siswa baca jawaban miliknya
create policy "jawaban_admin_all" on public.jawaban
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "jawaban_siswa_own_select" on public.jawaban
  for select to authenticated
  using (
    public.is_siswa()
    and exists (
      select 1 from public.sesi_ujian su
      where su.id = jawaban.sesi_id and su.siswa_id = auth.uid()
    )
  );
create policy "jawaban_guru_own_soal" on public.jawaban
  for select to authenticated
  using (
    public.is_guru()
    and exists (
      select 1 from public.soal s
      where s.id = jawaban.soal_id and s.pembuat_id = auth.uid()
    )
  );
create policy "jawaban_guru_grade_esai" on public.jawaban
  for update to authenticated
  using (
    public.is_guru()
    and exists (
      select 1 from public.soal s
      where s.id = jawaban.soal_id and s.pembuat_id = auth.uid() and s.tipe = 'esai'
    )
  )
  with check (
    public.is_guru()
    and exists (
      select 1 from public.soal s
      where s.id = jawaban.soal_id and s.pembuat_id = auth.uid() and s.tipe = 'esai'
    )
  );

-- violations: Admin baca semua, Siswa baca miliknya
create policy "violations_admin_all" on public.violations
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "violations_siswa_read" on public.violations
  for select to authenticated
  using (
    public.is_siswa()
    and exists (
      select 1 from public.sesi_ujian su
      where su.id = violations.sesi_id and su.siswa_id = auth.uid()
    )
  );

-- activity_log: Admin baca, semua pengguna terautentikasi boleh mencatat log dirinya sendiri
create policy "activity_admin_read" on public.activity_log
  for select to authenticated using (public.is_admin());
create policy "activity_insert_own" on public.activity_log
  for insert to authenticated with check (user_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. FUNGSI SERVER (RPC SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- A. Waktu Server (sumber kebenaran timer & jadwal)
create or replace function public.get_server_time()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select now();
$$;

-- B. Klaim Sesi Tunggal (memutuskan sesi perangkat sebelumnya)
create or replace function public.claim_single_session(p_session_token text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Tidak terautentikasi';
  end if;

  update public.profiles
  set session_token = p_session_token,
      last_seen_at = now()
  where id = auth.uid();

  insert into public.activity_log(user_id, aksi, target, detail)
  values (auth.uid(), 'login', 'auth', jsonb_build_object('session_claimed', true));

  return true;
end;
$$;

-- C. Mulai atau Lanjutkan Ujian (dengan pengacakan unik per siswa di server)
create or replace function public.start_or_resume_exam(p_ujian_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_ujian public.ujian%rowtype;
  v_sesi public.sesi_ujian%rowtype;
  v_urutan jsonb := '[]'::jsonb;
  v_soal record;
  v_opts jsonb;
  v_shuffled_opts jsonb;
  v_sisa_detik int;
begin
  if v_uid is null then
    raise exception 'Sesi login tidak valid.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found or v_profile.role <> 'siswa' or v_profile.aktif = false then
    raise exception 'Akun tidak memiliki akses siswa aktif.';
  end if;

  select * into v_ujian from public.ujian where id = p_ujian_id;
  if not found then
    raise exception 'Ujian tidak ditemukan.';
  end if;

  if not exists (
    select 1 from public.ujian_kelas
    where ujian_id = p_ujian_id and kelas_id = v_profile.kelas_id
  ) then
    raise exception 'Ujian ini tidak dijadwalkan untuk kelas Anda.';
  end if;

  select * into v_sesi from public.sesi_ujian
  where ujian_id = p_ujian_id and siswa_id = v_uid;

  if found then
    if v_sesi.status in ('selesai', 'diskualifikasi') then
      return jsonb_build_object(
        'sesi_id', v_sesi.id,
        'status', v_sesi.status,
        'total_soal', jsonb_array_length(v_sesi.urutan_soal),
        'sisa_detik', 0,
        'nilai', case when v_ujian.tampilkan_hasil then v_sesi.nilai else null end
      );
    end if;

    v_sisa_detik := greatest(
      0,
      extract(epoch from (
        least(
          v_sesi.mulai_at + ((v_ujian.durasi_menit + v_sesi.tambahan_waktu_menit) * interval '1 minute'),
          v_ujian.selesai + (v_sesi.tambahan_waktu_menit * interval '1 minute')
        ) - now()
      ))::int
    );

    if v_sisa_detik <= 0 and v_sesi.status = 'berlangsung' then
      perform public.submit_and_grade_exam(v_sesi.id);
      select * into v_sesi from public.sesi_ujian where id = v_sesi.id;
      return jsonb_build_object(
        'sesi_id', v_sesi.id,
        'status', v_sesi.status,
        'total_soal', jsonb_array_length(v_sesi.urutan_soal),
        'sisa_detik', 0,
        'nilai', case when v_ujian.tampilkan_hasil then v_sesi.nilai else null end
      );
    end if;

    return jsonb_build_object(
      'sesi_id', v_sesi.id,
      'status', v_sesi.status,
      'total_soal', jsonb_array_length(v_sesi.urutan_soal),
      'sisa_detik', v_sisa_detik,
      'batas_pelanggaran', v_ujian.batas_pelanggaran,
      'wajib_kamera', v_ujian.wajib_kamera
    );
  end if;

  -- Belum ada sesi: cek jadwal server
  if now() < v_ujian.mulai then
    raise exception 'Ujian belum dimulai berdasarkan waktu server.';
  end if;
  if now() > v_ujian.selesai then
    raise exception 'Waktu jadwal ujian telah berakhir.';
  end if;

  -- Susun urutan soal + urutan pilihan unik untuk siswa ini
  for v_soal in
    select s.id, s.tipe, s.pilihan, us.urutan
    from public.ujian_soal us
    join public.soal s on s.id = us.soal_id
    where us.ujian_id = p_ujian_id
    order by
      case when v_ujian.acak_soal then md5(s.id::text || v_uid::text || p_ujian_id::text) else lpad(us.urutan::text, 8, '0') end
  loop
    v_shuffled_opts := null;
    if v_soal.tipe in ('pg', 'pg_kompleks') and v_soal.pilihan is not null then
      if v_ujian.acak_pilihan then
        select jsonb_agg(elem->>'id' order by md5((elem->>'id') || v_uid::text || v_soal.id::text))
        into v_shuffled_opts
        from jsonb_array_elements(v_soal.pilihan) as elem;
      else
        select jsonb_agg(elem->>'id')
        into v_shuffled_opts
        from jsonb_array_elements(v_soal.pilihan) as elem;
      end if;
    end if;

    v_urutan := v_urutan || jsonb_build_array(
      jsonb_build_object('soal_id', v_soal.id, 'pilihan_order', v_shuffled_opts)
    );
  end loop;

  if jsonb_array_length(v_urutan) = 0 then
    raise exception 'Ujian ini belum memiliki soal.';
  end if;

  v_sisa_detik := least(
    v_ujian.durasi_menit * 60,
    extract(epoch from (v_ujian.selesai - now()))::int
  );

  insert into public.sesi_ujian (
    ujian_id, siswa_id, mulai_at, status, sisa_waktu, urutan_soal, last_heartbeat
  ) values (
    p_ujian_id, v_uid, now(), 'berlangsung', v_sisa_detik, v_urutan, now()
  )
  returning * into v_sesi;

  insert into public.activity_log(user_id, aksi, target, detail)
  values (v_uid, 'mulai_ujian', p_ujian_id::text, jsonb_build_object('sesi_id', v_sesi.id));

  return jsonb_build_object(
    'sesi_id', v_sesi.id,
    'status', v_sesi.status,
    'total_soal', jsonb_array_length(v_sesi.urutan_soal),
    'sisa_detik', v_sisa_detik,
    'batas_pelanggaran', v_ujian.batas_pelanggaran,
    'wajib_kamera', v_ujian.wajib_kamera
  );
end;
$$;

-- D. Ambil 1 Soal per Permintaan (TANPA kunci jawaban)
create or replace function public.get_exam_question(p_sesi_id uuid, p_index int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sesi public.sesi_ujian%rowtype;
  v_ujian public.ujian%rowtype;
  v_item jsonb;
  v_soal public.soal%rowtype;
  v_jawaban public.jawaban%rowtype;
  v_pilihan_ordered jsonb := null;
  v_opt_id text;
  v_sisa_detik int;
  v_status_map jsonb;
begin
  select * into v_sesi from public.sesi_ujian where id = p_sesi_id;
  if not found or v_sesi.siswa_id <> v_uid then
    raise exception 'Sesi ujian tidak ditemukan atau bukan milik Anda.';
  end if;

  select * into v_ujian from public.ujian where id = v_sesi.ujian_id;

  if v_sesi.status = 'terkunci' then
    return jsonb_build_object('locked', true, 'status', 'terkunci');
  end if;
  if v_sesi.status in ('selesai', 'diskualifikasi') then
    return jsonb_build_object('finished', true, 'status', v_sesi.status);
  end if;

  v_sisa_detik := greatest(
    0,
    extract(epoch from (
      least(
        v_sesi.mulai_at + ((v_ujian.durasi_menit + v_sesi.tambahan_waktu_menit) * interval '1 minute'),
        v_ujian.selesai + (v_sesi.tambahan_waktu_menit * interval '1 minute')
      ) - now()
    ))::int
  );

  if v_sisa_detik <= 0 then
    perform public.submit_and_grade_exam(p_sesi_id);
    return jsonb_build_object('finished', true, 'status', 'selesai', 'sisa_detik', 0);
  end if;

  if p_index < 0 or p_index >= jsonb_array_length(v_sesi.urutan_soal) then
    raise exception 'Nomor soal di luar jangkauan.';
  end if;

  v_item := v_sesi.urutan_soal -> p_index;
  select * into v_soal from public.soal where id = (v_item->>'soal_id')::uuid;

  -- Susun ulang pilihan sesuai pilihan_order siswa (tanpa menyertakan kunci jawaban)
  if v_soal.pilihan is not null then
    if v_item->'pilihan_order' is not null and jsonb_typeof(v_item->'pilihan_order') = 'array' then
      v_pilihan_ordered := '[]'::jsonb;
      for v_opt_id in select jsonb_array_elements_text(v_item->'pilihan_order')
      loop
        v_pilihan_ordered := v_pilihan_ordered || coalesce(
          (
            select jsonb_agg(elem)
            from jsonb_array_elements(v_soal.pilihan) elem
            where elem->>'id' = v_opt_id
          ),
          '[]'::jsonb
        );
      end loop;
    else
      v_pilihan_ordered := v_soal.pilihan;
    end if;
  end if;

  select * into v_jawaban from public.jawaban
  where sesi_id = p_sesi_id and soal_id = v_soal.id;

  -- Ringkasan status semua nomor soal (hanya terjawab/ragu, BUKAN isi soal)
  select jsonb_agg(
    jsonb_build_object(
      'index', idx - 1,
      'soal_id', elem->>'soal_id',
      'terjawab', exists (
        select 1 from public.jawaban j
        where j.sesi_id = p_sesi_id
          and j.soal_id = (elem->>'soal_id')::uuid
          and j.jawaban <> '{}'::jsonb
          and coalesce(j.jawaban->>'selected', '') <> ''
          or (j.sesi_id = p_sesi_id and j.soal_id = (elem->>'soal_id')::uuid and jsonb_array_length(coalesce(j.jawaban->'selected_list', '[]'::jsonb)) > 0)
          or (j.sesi_id = p_sesi_id and j.soal_id = (elem->>'soal_id')::uuid and coalesce(trim(j.jawaban->>'text'), '') <> '')
      ),
      'ragu', coalesce((
        select j.ragu from public.jawaban j
        where j.sesi_id = p_sesi_id and j.soal_id = (elem->>'soal_id')::uuid
      ), false)
    )
  )
  into v_status_map
  from jsonb_array_elements(v_sesi.urutan_soal) with ordinality as t(elem, idx);

  update public.sesi_ujian
  set last_heartbeat = now(), sisa_waktu = v_sisa_detik
  where id = p_sesi_id;

  return jsonb_build_object(
    'index', p_index,
    'total_soal', jsonb_array_length(v_sesi.urutan_soal),
    'sisa_detik', v_sisa_detik,
    'soal', jsonb_build_object(
      'id', v_soal.id,
      'tipe', v_soal.tipe,
      'teks', v_soal.teks,
      'gambar_url', v_soal.gambar_url,
      'pilihan', v_pilihan_ordered,
      'bobot', v_soal.bobot
    ),
    'jawaban_tersimpan', coalesce(v_jawaban.jawaban, '{}'::jsonb),
    'ragu', coalesce(v_jawaban.ragu, false),
    'navigasi', coalesce(v_status_map, '[]'::jsonb)
  );
end;
$$;

-- E. Simpan Jawaban (Autosave & Sinkronisasi Offline)
create or replace function public.save_exam_answer(
  p_sesi_id uuid,
  p_soal_id uuid,
  p_jawaban jsonb,
  p_ragu boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sesi public.sesi_ujian%rowtype;
  v_ujian public.ujian%rowtype;
  v_sisa_detik int;
begin
  select * into v_sesi from public.sesi_ujian where id = p_sesi_id;
  if not found or v_sesi.siswa_id <> v_uid then
    raise exception 'Sesi ujian tidak valid.';
  end if;

  if v_sesi.status <> 'berlangsung' then
    return jsonb_build_object('saved', false, 'status', v_sesi.status);
  end if;

  select * into v_ujian from public.ujian where id = v_sesi.ujian_id;
  v_sisa_detik := greatest(
    0,
    extract(epoch from (
      least(
        v_sesi.mulai_at + ((v_ujian.durasi_menit + v_sesi.tambahan_waktu_menit) * interval '1 minute'),
        v_ujian.selesai + (v_sesi.tambahan_waktu_menit * interval '1 minute')
      ) - now()
    ))::int
  );

  if v_sisa_detik <= 0 then
    perform public.submit_and_grade_exam(p_sesi_id);
    return jsonb_build_object('saved', false, 'status', 'selesai', 'sisa_detik', 0);
  end if;

  -- Pastikan soal termasuk dalam ujian sesi ini
  if not exists (
    select 1 from jsonb_array_elements(v_sesi.urutan_soal) elem
    where (elem->>'soal_id')::uuid = p_soal_id
  ) then
    raise exception 'Soal tidak terdaftar dalam sesi ini.';
  end if;

  insert into public.jawaban(sesi_id, soal_id, jawaban, ragu, updated_at)
  values (p_sesi_id, p_soal_id, coalesce(p_jawaban, '{}'::jsonb), coalesce(p_ragu, false), now())
  on conflict (sesi_id, soal_id)
  do update set
    jawaban = excluded.jawaban,
    ragu = excluded.ragu,
    updated_at = now();

  update public.sesi_ujian
  set last_heartbeat = now(), sisa_waktu = v_sisa_detik
  where id = p_sesi_id;

  return jsonb_build_object('saved', true, 'sisa_detik', v_sisa_detik);
end;
$$;

-- F. Catat Pelanggaran Anti-Nyontek & Kunci Otomatis Jika Mencapai Batas
create or replace function public.record_violation(
  p_sesi_id uuid,
  p_jenis text,
  p_detail text default null,
  p_durasi_detik int default 0,
  p_bukti_foto_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sesi public.sesi_ujian%rowtype;
  v_ujian public.ujian%rowtype;
  v_count int;
  v_new_status text;
begin
  select * into v_sesi from public.sesi_ujian where id = p_sesi_id;
  if not found or v_sesi.siswa_id <> v_uid then
    raise exception 'Sesi ujian tidak ditemukan.';
  end if;

  if v_sesi.status in ('selesai', 'diskualifikasi') then
    return jsonb_build_object('status', v_sesi.status, 'count', 0);
  end if;

  select * into v_ujian from public.ujian where id = v_sesi.ujian_id;

  insert into public.violations(sesi_id, jenis, detail, durasi_detik, bukti_foto_url)
  values (p_sesi_id, p_jenis, p_detail, coalesce(p_durasi_detik, 0), p_bukti_foto_url);

  -- Foto kamera berkala tidak dihitung sebagai pelanggaran penguncian
  if p_jenis = 'foto_kamera' then
    select count(*) into v_count from public.violations
    where sesi_id = p_sesi_id and jenis <> 'foto_kamera';
    return jsonb_build_object(
      'status', v_sesi.status,
      'violation_count', v_count,
      'batas_pelanggaran', v_ujian.batas_pelanggaran
    );
  end if;

  select count(*) into v_count from public.violations
  where sesi_id = p_sesi_id and jenis <> 'foto_kamera';

  v_new_status := v_sesi.status;
  if v_count >= v_ujian.batas_pelanggaran then
    v_new_status := 'terkunci';
    update public.sesi_ujian set status = 'terkunci' where id = p_sesi_id;
  end if;

  insert into public.activity_log(user_id, aksi, target, detail)
  values (v_uid, 'pelanggaran_ujian', p_sesi_id::text, jsonb_build_object('jenis', p_jenis, 'count', v_count, 'terkunci', v_new_status = 'terkunci'));

  return jsonb_build_object(
    'status', v_new_status,
    'violation_count', v_count,
    'batas_pelanggaran', v_ujian.batas_pelanggaran
  );
end;
$$;

-- G. Penilaian Otomatis di Server & Akhiri Ujian
create or replace function public.submit_and_grade_exam(p_sesi_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sesi public.sesi_ujian%rowtype;
  v_ujian public.ujian%rowtype;
  v_rec record;
  v_total_bobot numeric := 0;
  v_earned numeric := 0;
  v_final_score numeric := 0;
  v_ans_arr text[];
  v_key_arr text[];
  v_acc text;
  v_matched boolean;
begin
  select * into v_sesi from public.sesi_ujian where id = p_sesi_id;
  if not found then
    raise exception 'Sesi ujian tidak ditemukan.';
  end if;

  if v_sesi.siswa_id <> v_uid and not public.is_admin() then
    raise exception 'Anda tidak berhak menyelesaikan sesi ini.';
  end if;

  select * into v_ujian from public.ujian where id = v_sesi.ujian_id;

  if v_sesi.status = 'selesai' then
    return jsonb_build_object(
      'status', 'selesai',
      'nilai', case when v_ujian.tampilkan_hasil or public.is_admin() then v_sesi.nilai else null end,
      'tampilkan_hasil', v_ujian.tampilkan_hasil
    );
  end if;

  for v_rec in
    select
      s.id as soal_id,
      s.tipe,
      s.bobot,
      kj.kunci,
      j.jawaban,
      j.nilai_manual
    from public.ujian_soal us
    join public.soal s on s.id = us.soal_id
    left join public.kunci_jawaban kj on kj.soal_id = s.id
    left join public.jawaban j on j.soal_id = s.id and j.sesi_id = p_sesi_id
    where us.ujian_id = v_sesi.ujian_id
  loop
    v_total_bobot := v_total_bobot + coalesce(v_rec.bobot, 1);

    if v_rec.jawaban is null then
      continue;
    end if;

    if v_rec.tipe in ('pg', 'benar_salah') then
      if coalesce(v_rec.jawaban->>'selected', '') = coalesce(v_rec.kunci->>'correct', '') then
        v_earned := v_earned + v_rec.bobot;
      end if;

    elsif v_rec.tipe = 'pg_kompleks' then
      select array_agg(x order by x) into v_ans_arr
      from jsonb_array_elements_text(coalesce(v_rec.jawaban->'selected_list', '[]'::jsonb)) x;

      select array_agg(x order by x) into v_key_arr
      from jsonb_array_elements_text(coalesce(v_rec.kunci->'correct_list', '[]'::jsonb)) x;

      if v_ans_arr is not null and v_key_arr is not null and v_ans_arr = v_key_arr then
        v_earned := v_earned + v_rec.bobot;
      end if;

    elsif v_rec.tipe = 'isian_singkat' then
      v_matched := false;
      for v_acc in
        select jsonb_array_elements_text(coalesce(v_rec.kunci->'accepted', '[]'::jsonb))
      loop
        if lower(trim(coalesce(v_rec.jawaban->>'text', ''))) = lower(trim(v_acc)) then
          v_matched := true;
          exit;
        end if;
      end loop;
      if v_matched then
        v_earned := v_earned + v_rec.bobot;
      end if;

    elsif v_rec.tipe = 'esai' then
      v_earned := v_earned + least(v_rec.bobot, greatest(0, coalesce(v_rec.nilai_manual, 0)));
    end if;
  end loop;

  if v_total_bobot > 0 then
    v_final_score := round((v_earned / v_total_bobot) * 100.0, 2);
  end if;

  update public.sesi_ujian
  set
    status = 'selesai',
    selesai_at = now(),
    sisa_waktu = 0,
    nilai = v_final_score
  where id = p_sesi_id;

  insert into public.activity_log(user_id, aksi, target, detail)
  values (v_uid, 'selesai_ujian', p_sesi_id::text, jsonb_build_object('nilai', v_final_score));

  return jsonb_build_object(
    'status', 'selesai',
    'nilai', case when v_ujian.tampilkan_hasil or public.is_admin() then v_final_score else null end,
    'tampilkan_hasil', v_ujian.tampilkan_hasil
  );
end;
$$;

-- H. Hitung Ulang Nilai Setelah Penilaian Esai Manual oleh Guru/Admin
create or replace function public.recalculate_session_score(p_sesi_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sesi public.sesi_ujian%rowtype;
  v_rec record;
  v_total_bobot numeric := 0;
  v_earned numeric := 0;
  v_final_score numeric := 0;
  v_ans_arr text[];
  v_key_arr text[];
  v_acc text;
  v_matched boolean;
begin
  if not (public.is_admin() or public.is_guru()) then
    raise exception 'Hanya admin atau guru yang dapat menghitung ulang nilai.';
  end if;

  select * into v_sesi from public.sesi_ujian where id = p_sesi_id;
  if not found then
    raise exception 'Sesi ujian tidak ditemukan.';
  end if;

  for v_rec in
    select
      s.id as soal_id,
      s.tipe,
      s.bobot,
      kj.kunci,
      j.jawaban,
      j.nilai_manual
    from public.ujian_soal us
    join public.soal s on s.id = us.soal_id
    left join public.kunci_jawaban kj on kj.soal_id = s.id
    left join public.jawaban j on j.soal_id = s.id and j.sesi_id = p_sesi_id
    where us.ujian_id = v_sesi.ujian_id
  loop
    v_total_bobot := v_total_bobot + coalesce(v_rec.bobot, 1);
    if v_rec.jawaban is null then
      continue;
    end if;

    if v_rec.tipe in ('pg', 'benar_salah') then
      if coalesce(v_rec.jawaban->>'selected', '') = coalesce(v_rec.kunci->>'correct', '') then
        v_earned := v_earned + v_rec.bobot;
      end if;
    elsif v_rec.tipe = 'pg_kompleks' then
      select array_agg(x order by x) into v_ans_arr
      from jsonb_array_elements_text(coalesce(v_rec.jawaban->'selected_list', '[]'::jsonb)) x;
      select array_agg(x order by x) into v_key_arr
      from jsonb_array_elements_text(coalesce(v_rec.kunci->'correct_list', '[]'::jsonb)) x;
      if v_ans_arr is not null and v_key_arr is not null and v_ans_arr = v_key_arr then
        v_earned := v_earned + v_rec.bobot;
      end if;
    elsif v_rec.tipe = 'isian_singkat' then
      v_matched := false;
      for v_acc in select jsonb_array_elements_text(coalesce(v_rec.kunci->'accepted', '[]'::jsonb))
      loop
        if lower(trim(coalesce(v_rec.jawaban->>'text', ''))) = lower(trim(v_acc)) then
          v_matched := true; exit;
        end if;
      end loop;
      if v_matched then v_earned := v_earned + v_rec.bobot; end if;
    elsif v_rec.tipe = 'esai' then
      v_earned := v_earned + least(v_rec.bobot, greatest(0, coalesce(v_rec.nilai_manual, 0)));
    end if;
  end loop;

  if v_total_bobot > 0 then
    v_final_score := round((v_earned / v_total_bobot) * 100.0, 2);
  end if;

  update public.sesi_ujian set nilai = v_final_score where id = p_sesi_id;
  return v_final_score;
end;
$$;

-- I. Aksi Pengawasan Admin pada Peserta Ujian
create or replace function public.admin_session_action(
  p_sesi_id uuid,
  p_action text,
  p_extra_minutes int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sesi public.sesi_ujian%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang diizinkan melakukan aksi pengawasan.';
  end if;

  select * into v_sesi from public.sesi_ujian where id = p_sesi_id;
  if not found then
    raise exception 'Sesi tidak ditemukan.';
  end if;

  if p_action = 'unlock' then
    update public.sesi_ujian set status = 'berlangsung' where id = p_sesi_id;
  elsif p_action = 'add_time' then
    update public.sesi_ujian
    set tambahan_waktu_menit = tambahan_waktu_menit + greatest(1, coalesce(p_extra_minutes, 5))
    where id = p_sesi_id;
  elsif p_action = 'force_finish' then
    perform public.submit_and_grade_exam(p_sesi_id);
  elsif p_action = 'disqualify' then
    update public.sesi_ujian
    set status = 'diskualifikasi', selesai_at = now(), nilai = 0, sisa_waktu = 0
    where id = p_sesi_id;
  elsif p_action = 'reset_attempt' then
    delete from public.sesi_ujian where id = p_sesi_id;
  elsif p_action = 'reset_login' then
    update public.profiles set session_token = null where id = v_sesi.siswa_id;
  else
    raise exception 'Aksi tidak dikenali.';
  end if;

  insert into public.activity_log(user_id, aksi, target, detail)
  values (auth.uid(), 'admin_' || p_action, p_sesi_id::text, jsonb_build_object('extra_minutes', p_extra_minutes));

  return jsonb_build_object('ok', true, 'action', p_action);
end;
$$;

-- J. Analisis Butir Soal (Hanya Admin)
create or replace function public.get_exam_item_analysis(p_ujian_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Hanya admin yang dapat mengakses analisis butir soal.';
  end if;

  with peserta as (
    select id from public.sesi_ujian
    where ujian_id = p_ujian_id and status = 'selesai'
  ),
  butir as (
    select
      us.urutan,
      s.id as soal_id,
      s.tipe,
      left(s.teks, 120) as cuplikan_teks,
      s.bobot,
      s.tingkat_kesulitan,
      (select count(*) from peserta) as total_peserta,
      (
        select count(*) from peserta p
        join public.jawaban j on j.sesi_id = p.id and j.soal_id = s.id
        left join public.kunci_jawaban kj on kj.soal_id = s.id
        where
          (s.tipe in ('pg', 'benar_salah') and coalesce(j.jawaban->>'selected', '') = coalesce(kj.kunci->>'correct', ''))
          or (s.tipe = 'pg_kompleks' and (
            select array_agg(x order by x) from jsonb_array_elements_text(coalesce(j.jawaban->'selected_list', '[]'::jsonb)) x
          ) = (
            select array_agg(x order by x) from jsonb_array_elements_text(coalesce(kj.kunci->'correct_list', '[]'::jsonb)) x
          ))
          or (s.tipe = 'isian_singkat' and exists (
            select 1 from jsonb_array_elements_text(coalesce(kj.kunci->'accepted', '[]'::jsonb)) acc
            where lower(trim(coalesce(j.jawaban->>'text', ''))) = lower(trim(acc))
          ))
          or (s.tipe = 'esai' and coalesce(j.nilai_manual, 0) >= (s.bobot * 0.6))
      ) as jumlah_benar
    from public.ujian_soal us
    join public.soal s on s.id = us.soal_id
    where us.ujian_id = p_ujian_id
    order by us.urutan asc
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'urutan', urutan,
      'soal_id', soal_id,
      'tipe', tipe,
      'cuplikan_teks', cuplikan_teks,
      'bobot', bobot,
      'tingkat_kesulitan', tingkat_kesulitan,
      'total_peserta', total_peserta,
      'jumlah_benar', jumlah_benar,
      'indeks_kesukaran', case when total_peserta > 0 then round((jumlah_benar::numeric / total_peserta::numeric), 2) else 0 end
    )
  ), '[]'::jsonb)
  into v_result
  from butir;

  return v_result;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. SUPABASE STORAGE BUCKETS & POLICIES
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values
  ('soal-images', 'soal-images', true),
  ('school-assets', 'school-assets', true),
  ('proctoring-photos', 'proctoring-photos', false)
on conflict (id) do nothing;

-- soal-images: Guru & Admin bisa upload, semua bisa baca
create policy "soal_images_public_read" on storage.objects
  for select using (bucket_id = 'soal-images');
create policy "soal_images_guru_admin_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'soal-images' and (public.is_admin() or public.is_guru()));
create policy "soal_images_guru_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'soal-images' and (public.is_admin() or owner = auth.uid()));

-- school-assets: Admin upload, semua baca
create policy "school_assets_public_read" on storage.objects
  for select using (bucket_id = 'school-assets');
create policy "school_assets_admin_write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'school-assets' and public.is_admin());

-- proctoring-photos: Siswa upload foto ke folder miliknya, Admin baca semua
create policy "proctoring_siswa_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'proctoring-photos'
    and public.is_siswa()
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "proctoring_admin_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'proctoring-photos' and public.is_admin());

-- ----------------------------------------------------------------------------
-- 7. SUPABASE REALTIME PUBLICATION
-- ----------------------------------------------------------------------------

do $$
begin
  alter publication supabase_realtime add table public.sesi_ujian;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.violations;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
end $$;
