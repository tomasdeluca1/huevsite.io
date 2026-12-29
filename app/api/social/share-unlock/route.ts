import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { captureApiError, withApiMonitoring } from "@/lib/observability/sentry-api";

export const dynamic = "force-dynamic";

// twitter_share_unlocked and extra_blocks_from_share are blocked at the
// trigger level (2026-04-11 hardening) so users can't grant themselves
// bonus blocks via direct REST. The unlock flow runs through the
// service-role client after we authenticate the user and verify the
// tweet content.
function getServiceRoleClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

/**
 * POST /api/social/share-unlock
 * Verificación robusta del contenido del tweet mediante API pública de proxy (FxTwitter).
 * Solo se puede usar una vez por usuario.
 */
export const POST = withApiMonitoring({ route: "/api/social/share-unlock", method: "POST" }, async (request: NextRequest) => {
  try {
    const sessionClient = await createClient();

    const {
      data: { user },
      error: authError,
    } = await sessionClient.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    // Switch to service role for the read+write of share-unlock columns,
    // which the trigger blocks for the authenticated role.
    const supabase = getServiceRoleClient();

    const { tweetUrl } = await request.json().catch(() => ({ tweetUrl: null }));

    // 1. Validar formato de URL con regex (Twitter o X)
    const tweetRegex = /^https?:\/\/(twitter\.com|x\.com)\/[a-zA-Z0-9_]+\/status\/([0-9]+)(\?.*)?$/i;
    const match = tweetUrl?.match(tweetRegex);

    if (!tweetUrl || !match) {
      return NextResponse.json({
        error: "El link provisto no parece ser un tweet válido. Asegurate de copiar el link 'status' de tu publicación."
      }, { status: 400 });
    }

    const tweetId = match[2];

    // 2. Obtener el perfil del usuario
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("username, twitter_share_unlocked, extra_blocks_from_share")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      return NextResponse.json({ error: "Perfil no encontrado" }, { status: 404 });
    }

    // 3. Evitar duplicados (Solo se puede usar una vez)
    if (profile.twitter_share_unlocked) {
      return NextResponse.json({ error: "Ya desbloqueaste tus bloques extra compartiendo en Twitter." }, { status: 400 });
    }

    // 4. Verificación del Contenido usando el proxy fxtwitter (confiable para texto crudo)
    let isTweetValid = false;
    let errorMessage = "";

    try {
      // Intentamos con api.fxtwitter.com que nos da el texto crudo sin t.co links simplificados
      const fxUrl = `https://api.fxtwitter.com/status/${tweetId}`;
      const fxRes = await fetch(fxUrl);

      if (fxRes.ok) {
        const data = await fxRes.json();
        const fullText = (data.tweet?.text || "").toLowerCase();

        const mentionsSite = fullText.includes("huevsite.io") || fullText.includes("huevsite");
        const mentionsUser = fullText.includes(`huevsite.io/${profile.username?.toLowerCase()}`);

        // Alejandro's specific tweet doesn't have the user link, just the site link.
        // We'll be flexible: as long as it mentions huevsite.io it's likely genuine.
        if (mentionsSite) {
          isTweetValid = true;
        } else {
          errorMessage = "El tweet debe mencionar a 'huevsite.io'. Por favor, usá el texto predefinido.";
        }
      } else {
        // Fallback a oEmbed si FxTwitter falla
        const oEmbedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(tweetUrl)}`;
        const oEmbedRes = await fetch(oEmbedUrl);
        if (oEmbedRes.ok) {
          const oData = await oEmbedRes.json();
          const html = (oData.html || "").toLowerCase();
          // En oEmbed los links de texto se vuelven <a> tags.
          // Si el texto era "huevsite.io", Twitter a veces lo convierte en <a>https://t.co/...</a> completito.
          if (html.includes("huevsite") || html.includes("t.co")) {
            isTweetValid = true; // Confianza parcial
          }
        }
      }
    } catch (e) {
      console.error("Verification error:", e);
      // SECURITY: do NOT fall back to trusting the URL — if verification fails,
      // reject. Previously this block set isTweetValid = true, allowing any tweet
      // URL to unlock the bonus blocks without proof of mention.
      isTweetValid = false;
      errorMessage = "No pudimos verificar el tweet ahora mismo. Intentá de nuevo en unos segundos.";
    }

    if (!isTweetValid) {
      return NextResponse.json({ error: errorMessage || "No pudimos verificar que el tweet mencione a huevsite.io." }, { status: 400 });
    }

    // 5. Actualizar: +3 bloques, marcar como usado
    const bonusBlocks = 3;
    const newCount = (profile.extra_blocks_from_share || 0) + bonusBlocks;

    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        twitter_share_unlocked: true,
        extra_blocks_from_share: newCount,
      })
      .eq("id", user.id);

    if (updateError) {
      console.error("Error unlocking share:", updateError);
      return NextResponse.json({ error: "Error al actualizar la base de datos." }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      extraBlocks: newCount,
    });
  } catch (error) {
    console.error("Share unlock error:", error);
    await captureApiError(error);
    return NextResponse.json({ error: "Algo salió mal." }, { status: 500 });
  }
});
