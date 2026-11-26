// Supabase Edge Function: manage-user
// Digunakan oleh Admin untuk membuat, memperbarui, mereset password, atau menghapus akun pengguna.
// Memakai SUPABASE_SERVICE_ROLE_KEY hanya di server Supabase.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CreateUserInput {
  username: string;
  password: string;
  nama_lengkap: string;
  role: 'admin' | 'guru' | 'siswa';
  kelas_id?: string | null;
  aktif?: boolean;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Header otorisasi tidak ditemukan.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verifikasi identitas pemanggil memakai token JWT pengguna
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller }, error: authErr } = await callerClient.auth.getUser();
    if (authErr || !caller) {
      return new Response(JSON.stringify({ error: 'Sesi pengguna tidak valid.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('role, aktif')
      .eq('id', caller.id)
      .single();

    if (!callerProfile || callerProfile.role !== 'admin' || !callerProfile.aktif) {
      return new Response(JSON.stringify({ error: 'Akses ditolak. Hanya Admin yang diizinkan.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'create') {
      const payload = body.user as CreateUserInput;
      const usernameClean = payload.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
      if (!usernameClean || !payload.password || !payload.nama_lengkap) {
        return new Response(JSON.stringify({ error: 'Username, password, dan nama lengkap wajib diisi.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const internalEmail = `${usernameClean}@ujian.local`;

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: internalEmail,
        password: payload.password,
        email_confirm: true,
        user_metadata: { username: usernameClean, nama_lengkap: payload.nama_lengkap },
      });

      if (createErr || !created.user) {
        return new Response(JSON.stringify({ error: createErr?.message || 'Gagal membuat akun.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error: profErr } = await adminClient.from('profiles').insert({
        id: created.user.id,
        username: usernameClean,
        nama_lengkap: payload.nama_lengkap.trim(),
        role: payload.role,
        kelas_id: payload.role === 'siswa' ? payload.kelas_id || null : null,
        aktif: payload.aktif ?? true,
      });

      if (profErr) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return new Response(JSON.stringify({ error: profErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ ok: true, id: created.user.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'bulk_create') {
      const users = (body.users || []) as CreateUserInput[];
      const results: Array<{ username: string; ok: boolean; error?: string }> = [];

      for (const u of users) {
        const usernameClean = (u.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
        if (!usernameClean || !u.password || !u.nama_lengkap) {
          results.push({ username: u.username || '-', ok: false, error: 'Data tidak lengkap' });
          continue;
        }

        const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
          email: `${usernameClean}@ujian.local`,
          password: String(u.password),
          email_confirm: true,
          user_metadata: { username: usernameClean, nama_lengkap: u.nama_lengkap },
        });

        if (createErr || !created.user) {
          results.push({ username: usernameClean, ok: false, error: createErr?.message || 'Gagal' });
          continue;
        }

        const { error: profErr } = await adminClient.from('profiles').insert({
          id: created.user.id,
          username: usernameClean,
          nama_lengkap: u.nama_lengkap.trim(),
          role: u.role,
          kelas_id: u.role === 'siswa' ? u.kelas_id || null : null,
          aktif: true,
        });

        if (profErr) {
          await adminClient.auth.admin.deleteUser(created.user.id);
          results.push({ username: usernameClean, ok: false, error: profErr.message });
        } else {
          results.push({ username: usernameClean, ok: true });
        }
      }

      return new Response(JSON.stringify({ ok: true, results }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update') {
      const { id, nama_lengkap, role, kelas_id, aktif, new_password } = body;
      if (!id) {
        return new Response(JSON.stringify({ error: 'ID pengguna wajib disertakan.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (new_password && String(new_password).length >= 6) {
        const { error: pwErr } = await adminClient.auth.admin.updateUserById(id, {
          password: String(new_password),
        });
        if (pwErr) {
          return new Response(JSON.stringify({ error: pwErr.message }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }

      const updates: Record<string, unknown> = {};
      if (nama_lengkap !== undefined) updates.nama_lengkap = nama_lengkap;
      if (role !== undefined) updates.role = role;
      if (kelas_id !== undefined) updates.kelas_id = role === 'siswa' ? kelas_id : null;
      if (aktif !== undefined) updates.aktif = aktif;

      if (Object.keys(updates).length > 0) {
        const { error: updErr } = await adminClient.from('profiles').update(updates).eq('id', id);
        if (updErr) {
          return new Response(JSON.stringify({ error: updErr.message }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'delete') {
      const { id } = body;
      if (!id || id === caller.id) {
        return new Response(JSON.stringify({ error: 'Tidak dapat menghapus akun sendiri.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error: delErr } = await adminClient.auth.admin.deleteUser(id);
      if (delErr) {
        return new Response(JSON.stringify({ error: delErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Aksi tidak valid.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
