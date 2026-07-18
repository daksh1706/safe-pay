/**
 * supabase.ts — Supabase client configuration
 *
 * Two clients:
 *   supabase     → anon key (for auth and user-facing operations with RLS)
 *   supabaseAdmin → service_role key (for admin operations, bypasses RLS)
 *
 * Tables used:
 *   profiles          — extended user data (name, phone, upi_id, webauthn)
 * Storage buckets:
 *   avatars           — face capture images
 */
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL  = "https://fpxeqllproplyohwujrs.supabase.co";
const ANON_KEY      = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZweGVxbGxwcm9wbHlvaHd1anJzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQwMTc1ODQsImV4cCI6MjA5OTU5MzU4NH0.TlEqdxkxJEoeXIcSoPS6C1TkIAdQCXzXp53enath284";
const SERVICE_KEY   = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZweGVxbGxwcm9wbHlvaHd1anJzIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDAxNzU4NCwiZXhwIjoyMDk5NTkzNTg0fQ.U5BRWD2vGlLj-2fY2TZGqlm3A5wstwaSgR2uu0P_aUw";

export const supabase      = createClient(SUPABASE_URL, ANON_KEY);
export const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// ── Profile type ────────────────────────────────────────────────────────────
export interface UserProfile {
  id:                    string;
  name:                  string;
  email:                 string;
  phone:                 string;
  upi_id:                string;
  face_image_url:        string | null;
  webauthn_credential_id: string | null;
  webauthn_public_key:   string | null;
  created_at:            string;
}

// ── One-time DB setup (runs silently, safe to call multiple times) ──────────
export async function ensureSchema() {
  try {
    await supabaseAdmin.rpc("create_profiles_if_not_exists", {});
  } catch (e) {
    // Ignore ifRPC fails
  }

  try {
    await supabaseAdmin.storage.createBucket("avatars", {
      public: true,
      allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
      fileSizeLimit: 5 * 1024 * 1024,
    });
  } catch (e) {
    // Ignore if bucket creation fails
  }
}

// ── Hash helper ──────────────────────────────────────────────────────────────
async function hashString(str: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(str);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  return hashHex;
}

// ── Auth helpers ─────────────────────────────────────────────────────────────
export async function signUp(params: {
  email:    string;
  password: string;
  name:     string;
  phone:    string;
  upi_id:   string;
  webauthn_credential_id?: string;
  webauthn_public_key?:    string;
  face_image_url?:         string;
}) {
  // Proactive Check: Check if a user with this email already exists in auth.users
  try {
    const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
    const existingAuthUser = listData?.users?.find(
      u => u.email?.toLowerCase() === params.email.trim().toLowerCase()
    );

    if (existingAuthUser) {
      // Check if they have a profile
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("id", existingAuthUser.id)
        .maybeSingle();

      if (profile) {
        throw new Error("An account with this email address already exists. Please log in instead.");
      } else {
        // Stale auth user with no profile. Delete so we can recreate it clean.
        console.log(`[Self-Healing] Deleting stale auth user ${existingAuthUser.id} with no profile.`);
        await supabaseAdmin.auth.admin.deleteUser(existingAuthUser.id);
      }
    }
  } catch (err: any) {
    if (err.message?.includes("already exists")) {
      throw err;
    }
    console.warn("[Self-Healing] Stale auth check failed:", err.message);
  }

  // Pre-calculate password & phone hashes to include in metadata & profile
  const passHash = await hashString(params.password);
  const phoneHash = await hashString(params.phone);

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email:         params.email,
    password:      params.password,
    email_confirm: true,
    user_metadata: {
      name:                  params.name,
      phone:                 params.phone,
      upi_id:                params.upi_id,
      webauthn_credential_id: params.webauthn_credential_id || null,
      webauthn_public_key:   params.webauthn_public_key    || null,
      face_image_url:        params.face_image_url          || null,
      hashed_password:       passHash,
      hashed_phone:          phoneHash,
    },
  });
  if (error) throw error;

  // Establish local session so that user is automatically logged in
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email:    params.email,
    password: params.password,
  });
  if (signInErr) {
    console.warn("Failed to sign in automatically after admin user creation:", signInErr.message);
  }

  // Also upsert into profiles table via service role (bypasses RLS)
  if (data.user) {
    const basePayload = {
      id:                    data.user.id,
      name:                  params.name,
      email:                 params.email,
      phone:                 params.phone,
      upi_id:                params.upi_id,
      face_image_url:        params.face_image_url          || null,
      webauthn_credential_id: params.webauthn_credential_id || null,
      webauthn_public_key:   params.webauthn_public_key    || null,
    };

    let retries = 5;
    let success = false;
    let lastErr: any = null;

    while (retries > 0 && !success) {
      const { error: upsertErr } = await supabaseAdmin
        .from("profiles")
        .upsert({
          ...basePayload,
          hashed_password: passHash,
          hashed_phone: phoneHash,
        }, { onConflict: "id" });

      if (!upsertErr) {
        success = true;
      } else {
        lastErr = upsertErr;
        // If columns do not exist in the database yet, fallback to upserting without hashes
        if (upsertErr.message?.includes("column") && (upsertErr.message?.includes("hashed_password") || upsertErr.message?.includes("hashed_phone"))) {
          console.warn("[profiles upsert] DB schema lacks hashed_password/hashed_phone. Fallback to basic upsert.");
          const { error: fallbackErr } = await supabaseAdmin
            .from("profiles")
            .upsert(basePayload, { onConflict: "id" });
          if (!fallbackErr) {
            success = true;
            break;
          } else {
            lastErr = fallbackErr;
          }
        }
        console.warn(`[profiles upsert attempt failed, retrying in 1s. Retries left: ${retries - 1}]`, upsertErr.message);
        await new Promise(r => setTimeout(r, 1000)); // wait 1s for replication/propagation
        retries--;
      }
    }

    if (!success) {
      console.error("[profiles upsert error]", lastErr);
      
      // Fallback check: Did the database trigger successfully create the profile already?
      const { data: existingProfile } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("id", data.user.id)
        .maybeSingle();
      
      if (existingProfile) {
        console.log("Profile already exists in database (created by trigger). Bypassing upsert failure.");
      } else {
        throw new Error(`Profile creation failed: ${lastErr?.message || "Unknown error"}`);
      }
    }
  }

  return data;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  await supabase.auth.signOut();
}

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function updateProfileFace(userId: string, faceImageUrl: string) {
  // Update profiles table
  const { error: dbErr } = await supabaseAdmin
    .from("profiles")
    .update({ face_image_url: faceImageUrl })
    .eq("id", userId);
  
  if (dbErr) throw dbErr;

  // Update Auth User metadata
  const { error: authErr } = await supabase.auth.updateUser({
    data: { face_image_url: faceImageUrl }
  });

  if (authErr) throw authErr;
}

// ── Upload face image to Supabase Storage ───────────────────────────────────
export async function uploadFaceImage(userId: string, dataUrl: string): Promise<string | null> {
  try {
    const res     = await fetch(dataUrl);
    const blob    = await res.blob();
    const path    = `${userId}/face.jpg`;

    const { error } = await supabaseAdmin.storage
      .from("avatars")
      .upload(path, blob, { contentType: "image/jpeg", upsert: true });

    if (error) {
      console.warn("[Storage] Upload failed:", error.message);
      return null;
    }

    const { data: urlData } = supabaseAdmin.storage.from("avatars").getPublicUrl(path);
    return urlData.publicUrl;
  } catch (e) {
    console.warn("[Storage] Upload error:", e);
    return null;
  }
}

// ── Generate a UPI ID from email ─────────────────────────────────────────────
export function generateUpiId(email: string): string {
  const prefix = email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "");
  return `${prefix}@upi`;
}

// ── Bank Account & Balance Helpers ──────────────────────────────────────────
export async function getBankAccountBalance(userId: string): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from("bank_accounts")
      .select("balance")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      console.warn("Failed to fetch bank balance, defaulting:", error.message);
      return 85420.50;
    }

    if (!data) {
      const { data: profile } = await supabaseAdmin.from("profiles").select("upi_id").eq("id", userId).maybeSingle();
      const upiId = profile?.upi_id || `${userId}@sentinelpay`;
      const { data: newAcc, error: insertErr } = await supabaseAdmin
        .from("bank_accounts")
        .insert({ id: userId, upi_id: upiId, bank_name: "Sentinel Bank", balance: 85420.50 })
        .select("balance")
        .single();
      if (!insertErr && newAcc) return Number(newAcc.balance);
      return 85420.50;
    }

    return Number(data.balance);
  } catch (e) {
    console.warn("Error getting bank balance:", e);
    return 85420.50;
  }
}

export async function updateBankAccountBalance(userId: string, newBalance: number): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from("bank_accounts")
    .update({ balance: newBalance })
    .eq("id", userId)
    .select("balance")
    .single();

  if (error) {
    console.warn("Failed to update bank balance in Supabase:", error.message);
    throw error;
  }
  return Number(data.balance);
}

// ── Supabase Transaction Logging Helpers ─────────────────────────────────────
export async function logTransactionToSupabase(tx: {
  id: string;
  sender_upi: string;
  receiver_upi: string;
  amount: number;
  status: string;
  fraud_probability?: number;
  risk_band?: string;
  decision?: string;
  payee_name?: string;
}) {
  try {
    const { error } = await supabaseAdmin
      .from("supabase_transactions")
      .upsert({
        id: tx.id,
        sender_upi: tx.sender_upi,
        receiver_upi: tx.receiver_upi,
        amount: tx.amount,
        status: tx.status,
        fraud_probability: tx.fraud_probability ?? 0.0,
        risk_band: tx.risk_band ?? "LOW",
        decision: tx.decision ?? "ALLOW",
        payee_name: tx.payee_name ?? tx.receiver_upi,
      });

    if (error) {
      console.warn("Failed to log transaction to Supabase:", error.message);
    }
  } catch (e) {
    console.warn("Error logging transaction to Supabase:", e);
  }
}
