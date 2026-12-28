import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: "Non autorisé." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: adminRow, error: adminError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (adminError || adminRow?.role !== "admin") {
      return new Response(JSON.stringify({ error: "Seul l'administrateur peut créer des comptes." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const body = await req.json().catch(() => null);
    const fullName = typeof body?.full_name === "string" ? body.full_name.trim() : "";
    const role = body?.role;
    const classId = typeof body?.class_id === "string" ? body.class_id : null;
    const track = body?.track === "ecole" || body?.track === "renforcement" ? body.track : null;

    if (fullName.length < 2 || fullName.length > 80) {
      return new Response(JSON.stringify({ error: "Nom invalide." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (role !== "student" && role !== "teacher" && role !== "surveillant") {
      return new Response(JSON.stringify({ error: "Rôle invalide." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: seqRow } = await serviceClient
      .from("profiles")
      .select("email")
      // Correction : ilike (insensible à la casse) — les emails sont stockés en
      // minuscules (etu-0001@…), le .like "ETU-%" ne les trouvait jamais et
      // provoquait « Un compte existe déjà » à chaque création d'élève.
      .ilike("email", role === "student" ? "etu-%@csse-sada.sn" : "ens-%@csse-sada.sn")
      .order("email", { ascending: false })
      .limit(1)
      .maybeSingle();

    let seq = 1;
    if (seqRow?.email) {
      const match = seqRow.email.match(/([0-9]+)@/);
      if (match) seq = parseInt(match[1], 10) + 1;
    }
    const identifiant = role === "student" ? `ETU-${String(seq).padStart(4, "0")}` : `ENS-${String(seq).padStart(4, "0")}`;
    const email = `${identifiant.toLowerCase()}@csse-sada.sn`;
    const defaultPassword = "csse2026";

    const { data: created, error: createError } = await serviceClient.auth.admin.createUser({
      email,
      password: defaultPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });

    if (createError || !created?.user) {
      const detail = createError?.message ?? "";
      const message = detail.includes("already") || detail.includes("exist")
        ? "Un compte existe déjà avec ces informations."
        : "Le compte n'a pas pu être créé.";
      return new Response(JSON.stringify({ error: message }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { error: profileError } = await serviceClient.from("profiles").insert({
      id: created.user.id,
      full_name: fullName,
      email,
      role,
      class_id: role === "student" ? classId : null,
      track: role === "student" ? track : null,
    });

    if (profileError) {
      await serviceClient.auth.admin.deleteUser(created.user.id);
      return new Response(JSON.stringify({ error: "Le compte n'a pas pu être finalisé." }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(
      JSON.stringify({ identifiant, default_password: defaultPassword, full_name: fullName }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch {
    return new Response(JSON.stringify({ error: "Une erreur inattendue est survenue." }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
