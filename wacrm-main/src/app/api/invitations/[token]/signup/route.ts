// ============================================================
// POST /api/invitations/[token]/signup
//
// Public endpoint with valid invitation token.
// Supports both local PostgreSQL auth and Supabase Admin API:
// creates the user account, associates the profile with the invited
// account + role, enrolls the user in any assigned department_ids,
// and marks the invitation accepted.
// ============================================================

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createClient as createAdminClient } from "@supabase/supabase-js";

import { pool } from "@/lib/db";
import { hashInviteToken } from "@/lib/auth/invitations";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
  RATE_LIMITS,
} from "@/lib/rate-limit";

function hasSupabaseAdmin(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createAdminClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function handleLocalInviteSignup(
  token: string,
  email: string,
  password: string,
  fullName: string | undefined,
) {
  const tokenHash = hashInviteToken(token);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const invRes = await client.query(
      `SELECT * FROM public.account_invitations WHERE token_hash = $1 FOR UPDATE`,
      [tokenHash],
    );
    const inv = invRes.rows[0];
    if (!inv) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Invitation not found or invalid" },
        { status: 404 },
      );
    }
    if (inv.accepted_at) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Invitation has already been accepted" },
        { status: 400 },
      );
    }
    if (new Date(inv.expires_at) <= new Date()) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Invitation has expired" },
        { status: 400 },
      );
    }

    const existingUserRes = await client.query(
      `SELECT id, encrypted_password FROM auth.users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email],
    );

    let userId: string;
    const displayName = (fullName || "").trim() || email.split("@")[0];

    if (existingUserRes.rows.length > 0) {
      const existingUser = existingUserRes.rows[0];
      const valid = existingUser.encrypted_password
        ? await bcrypt.compare(password, existingUser.encrypted_password)
        : false;
      if (!valid) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error:
              "A user with this email address is already registered. Please enter your existing account password to join, or click 'Sign in' below.",
          },
          { status: 400 },
        );
      }
      userId = existingUser.id;
    } else {
      const hashedPassword = await bcrypt.hash(password, 10);
      const userRes = await client.query(
        `INSERT INTO auth.users (
          id, instance_id, email, encrypted_password, email_confirmed_at,
          raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
          $1, $2, NOW(),
          '{"provider":"email","providers":["email"]}'::jsonb,
          $3::jsonb, false, NOW(), NOW()
        ) RETURNING id`,
        [email, hashedPassword, JSON.stringify({ full_name: displayName })],
      );
      userId = userRes.rows[0].id;
    }

    const oldProfileRes = await client.query(
      `SELECT account_id FROM public.profiles WHERE user_id = $1 LIMIT 1`,
      [userId],
    );
    const orphanAccountId = oldProfileRes.rows[0]?.account_id as string | undefined;

    await client.query(
      `INSERT INTO public.profiles (user_id, account_id, account_role, full_name, email)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE
       SET account_id = EXCLUDED.account_id,
           account_role = EXCLUDED.account_role,
           full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
           email = EXCLUDED.email`,
      [userId, inv.account_id, inv.role, displayName, email],
    );

    await client.query(`DELETE FROM public.department_members WHERE user_id = $1`, [userId]);

    const deptIds = Array.isArray(inv.department_ids) ? inv.department_ids : [];
    if (deptIds.length > 0) {
      await client.query(
        `INSERT INTO public.department_members (account_id, department_id, user_id, role)
         SELECT $1, d.id, $2, 'agent'
         FROM public.departments d
         WHERE d.account_id = $1 AND d.id = ANY($3::uuid[])
         ON CONFLICT (department_id, user_id) DO NOTHING`,
        [inv.account_id, userId, deptIds],
      );
    }

    await client.query(
      `UPDATE public.account_invitations
       SET accepted_at = NOW(), accepted_by_user_id = $1
       WHERE id = $2`,
      [userId, inv.id],
    );

    if (orphanAccountId && orphanAccountId !== inv.account_id) {
      const otherMembers = await client.query(
        `SELECT 1 FROM public.profiles WHERE account_id = $1 AND user_id <> $2 LIMIT 1`,
        [orphanAccountId, userId],
      );
      if (otherMembers.rows.length === 0) {
        await client.query(`DELETE FROM public.accounts WHERE id = $1`, [orphanAccountId]);
      }
    }

    await client.query("COMMIT");
    return NextResponse.json({ ok: true, userId });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`invite-signup:${ip}`, RATE_LIMITS.invitationRedeem);
  if (!limit.success) return rateLimitResponse(limit);

  const { token } = await params;
  if (!token || typeof token !== "string") {
    return NextResponse.json({ error: "Invalid invitation token" }, { status: 400 });
  }

  let body: { email?: string; password?: string; fullName?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { email, password, fullName } = body;
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
  }
  if (!password || typeof password !== "string" || password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters" },
      { status: 400 },
    );
  }

  if (!hasSupabaseAdmin()) {
    try {
      return await handleLocalInviteSignup(token, email, password, fullName);
    } catch (err) {
      console.error("[invite-signup] local signup error:", err);
      return NextResponse.json(
        { error: "Failed to complete invitation signup" },
        { status: 500 },
      );
    }
  }

  const adminClient = getAdminClient();
  const tokenHash = hashInviteToken(token);

  // 1. Fetch & validate invitation
  const { data: inv, error: invError } = await adminClient
    .from("account_invitations")
    .select("*")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (invError || !inv) {
    return NextResponse.json(
      { error: "Invitation not found or invalid" },
      { status: 404 },
    );
  }

  if (inv.accepted_at) {
    return NextResponse.json(
      { error: "Invitation has already been accepted" },
      { status: 400 },
    );
  }

  if (new Date(inv.expires_at) <= new Date()) {
    return NextResponse.json(
      { error: "Invitation has expired" },
      { status: 400 },
    );
  }

  // 2. Create the user with confirmed email directly via Admin API
  const { data: userData, error: createError } =
    await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName || "" },
    });

  let userId: string;
  let orphanAccountId: string | undefined;

  if (createError) {
    if (
      createError.message.toLowerCase().includes("already been registered") ||
      createError.message.toLowerCase().includes("already registered")
    ) {
      const anonClient = createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const { data: signInData, error: signInError } =
        await anonClient.auth.signInWithPassword({ email, password });

      if (signInError || !signInData.user) {
        return NextResponse.json(
          {
            error:
              "A user with this email address is already registered. Please enter your existing account password to join, or click 'Sign in' below.",
          },
          { status: 400 },
        );
      }

      userId = signInData.user.id;
    } else {
      return NextResponse.json({ error: createError.message }, { status: 400 });
    }
  } else {
    userId = userData.user.id;
    const { data: profile } = await adminClient
      .from("profiles")
      .select("account_id")
      .eq("user_id", userId)
      .maybeSingle();

    orphanAccountId = profile?.account_id;
  }

  // 3. Upsert / update the user profile to belong to inviter's account with the invited role
  const { error: profileUpdateError } = await adminClient
    .from("profiles")
    .upsert(
      {
        user_id: userId,
        account_id: inv.account_id,
        account_role: inv.role,
        full_name: fullName || email.split("@")[0],
        email,
      },
      { onConflict: "user_id" },
    );

  if (profileUpdateError) {
    console.error("[invite-signup] profile update error:", profileUpdateError);
  }

  // Enroll into invited departments
  const deptIds = Array.isArray(inv.department_ids) ? inv.department_ids : [];
  await adminClient.from("department_members").delete().eq("user_id", userId);
  if (deptIds.length > 0) {
    const rows = deptIds.map((deptId: string) => ({
      account_id: inv.account_id,
      department_id: deptId,
      user_id: userId,
      role: "agent",
    }));
    await adminClient.from("department_members").insert(rows);
  }

  // 4. Mark the invitation as accepted
  await adminClient
    .from("account_invitations")
    .update({
      accepted_at: new Date().toISOString(),
      accepted_by_user_id: userId,
    })
    .eq("id", inv.id);

  // 5. Delete orphan initial account ONLY if user's profile was successfully moved to target account
  if (orphanAccountId && orphanAccountId !== inv.account_id && !profileUpdateError) {
    const { data: currentProfile } = await adminClient
      .from("profiles")
      .select("account_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (currentProfile?.account_id === inv.account_id) {
      await adminClient.from("accounts").delete().eq("id", orphanAccountId);
    }
  }

  return NextResponse.json({ ok: true, userId });
}
