import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { scoreService } from '@/lib/score-service'
import { checkAndPostWelcomeTweet } from '@/lib/twitter'
import { hasProAccess } from '@/lib/pro-access'
import { parseBlockViewFields } from '@/lib/mobile-order'
import { sanitizeBlockData } from '@/lib/safe-url'
import { normalizeBlockData } from '@/lib/social-url'
import { revalidatePublicProfile } from '@/lib/revalidate-public-profile'
import { captureApiError, withApiMonitoring } from '@/lib/observability/sentry-api'

export const dynamic = 'force-dynamic'

function parseBlockSiteScope(request: NextRequest) {
  return z.string().uuid().nullable().safeParse(request.nextUrl.searchParams.get('sub_site_id'))
}

// Sync the hero block's header fields (avatar + name + tagline) down to the
// owner's profiles row, so consumers that read the columns (recruiter, explore,
// OG, BDLS, badges) stay in sync with what the user actually set in their hero.
// Only mirror a field when the hero provides it: `image` follows avatarUrl when
// that key is present (preserving the old clear-on-empty behavior); name/tagline
// are only written when non-empty, so a partial save never wipes a modal-set value.
async function syncOwnerProfileFromHero(
  supabase: any,
  userId: string,
  subSiteId: string | null,
  heroData: any
) {
  const d = heroData || {};
  if (subSiteId) {
    const sub: any = { updated_at: new Date().toISOString() };
    if ('avatarUrl' in d) sub.avatar_url = d.avatarUrl || null;
    await supabase.from('sub_sites').update(sub).eq('id', subSiteId).eq('user_id', userId);
    return;
  }
  const update: any = {};
  if ('avatarUrl' in d) update.image = d.avatarUrl || null;
  if (typeof d.name === 'string' && d.name.trim()) update.name = d.name.trim();
  if (typeof d.tagline === 'string' && d.tagline.trim()) update.tagline = d.tagline.trim();
  if (Object.keys(update).length > 0) {
    await supabase.from('profiles').update(update).eq('id', userId);
  }
}

// PATCH /api/blocks/[id] - actualizar bloque
export const PATCH = withApiMonitoring({ route: '/api/blocks/[id]', method: 'PATCH' }, async (
  request: NextRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const sessionClient = await createClient()

    const { data: { user }, error: authError } = await sessionClient.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'No autenticado' },
        { status: 401 }
      )
    }

    const scope = parseBlockSiteScope(request)
    if (!scope.success) {
      return NextResponse.json({ error: 'Sub-sitio inválido' }, { status: 400 })
    }

    const supabase = createServiceRoleClient()

    const blockId = params.id
    const subSiteId = scope.data
    const body = await request.json()

    const lookup = supabase
      .from('blocks')
      .select('*')
      .eq('id', blockId)
      .eq('user_id', user.id)
    const { data: existingBlock, error: fetchError } = await (
      subSiteId === null ? lookup.is('sub_site_id', null) : lookup.eq('sub_site_id', subSiteId)
    ).maybeSingle()

    if (fetchError || !existingBlock) {
      return NextResponse.json(
        { error: 'Bloque no encontrado' },
        { status: 404 }
      )
    }

    // Campos de vista: se normalizan y validan en UN solo lugar (función pura,
    // fijada en scripts/verify-mobile-order.js). 400 si son inválidos o si llegan
    // las dos grafías; el gate Pro y la escritura usan SOLO `viewFields`, nunca el
    // body crudo, así ninguna grafía sin validar llega a la columna.
    const viewParse = parseBlockViewFields(body)
    if (!viewParse.ok) {
      return NextResponse.json(
        { error: 'visible_on o mobile_order inválido' },
        { status: 400 }
      )
    }
    const viewFields = viewParse.fields

    // Gate Pro: sin Pro (prueba incluida, mismo criterio que el perfil público)
    // solo se acepta 'both', que además permite volver a la configuración base.
    if (viewFields.visible_on !== undefined && viewFields.visible_on !== 'both') {
      const { data: proProfile } = await supabase
        .from('profiles')
        .select('subscription_tier, pro_since, referral_reward_expires_at, free_trial_ends_at')
        .eq('id', user.id)
        .maybeSingle()
      if (!proProfile || !hasProAccess(proProfile)) {
        return NextResponse.json(
          { error: 'La visibilidad por vista es una función Pro.' },
          { status: 403 }
        )
      }
    }

    // Separar campos de PostgreSQL vs campos del payload JSON de 'data'
    // Los campos que van directamente a columnas PostgreSQL
    const pgColumns = ['type', 'order', 'col_span', 'row_span', 'visible']
    // Los campos que NO deben guardarse (son metadata o auto-generados)
    // Las cuatro grafías de los campos de vista se excluyen del bucle genérico: se
    // escriben más abajo desde `viewFields`, ya validadas.
    const excludeFields = ['id', 'user_id', 'created_at', 'updated_at', 'visible_on', 'visibleOn', 'mobile_order', 'mobileOrder']

    const updateData: any = {}
    const jsonData: any = {}

    Object.keys(body).forEach(key => {
      // Saltar campos excluidos
      if (excludeFields.includes(key)) {
        return;
      }

      // Manejar el caso de que el front nos mande un object anidado "data" directamente
      if (key === 'data') {
        Object.assign(jsonData, body[key]);
        return;
      }

      const snakeKey = key.replace(/([A-Z])/g, '_$1').toLowerCase()

      if (pgColumns.includes(snakeKey) || pgColumns.includes(key)) {
        // Campo va a columna PostgreSQL
        updateData[snakeKey] = body[key]
      } else {
        // Cualquier otro campo va al JSONB de 'data'
        jsonData[key] = body[key]
      }
    })

    Object.assign(updateData, viewFields)

    // Solo actualizar el JSONB si hay datos para él
    if (Object.keys(jsonData).length > 0) {
      const normalizedData = normalizeBlockData(existingBlock.type, sanitizeBlockData(jsonData), "strict")
      if (!normalizedData.ok) {
        return NextResponse.json({ error: normalizedData.error }, { status: 400 })
      }
      updateData.data = normalizedData.data
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: 'No hay datos para actualizar' },
        { status: 400 }
      )
    }

    // Actualizar bloque
    const update = supabase
      .from('blocks')
      .update(updateData)
      .eq('id', blockId)
      .eq('user_id', user.id)
    const { data: block, error: updateError } = await (
      subSiteId === null ? update.is('sub_site_id', null) : update.eq('sub_site_id', subSiteId)
    ).select().single()

    if (updateError) {
      console.error('Error updating block:', updateError)
      return NextResponse.json(
        { error: 'Error al actualizar bloque' },
        { status: 500 }
      )
    }

    if (existingBlock.type === 'hero') {
      await syncOwnerProfileFromHero(
        supabase,
        user.id,
        existingBlock.sub_site_id || null,
        jsonData
      );
    }

    // Log the activity to the feed
    const { error: activityError } = await supabase.from('activities').insert({
      user_id: user.id,
      type: 'block_update',
      data: {
        blockType: block.type,
        blockId: block.id,
        updateType: Object.keys(updateData).filter(k => k !== 'data')
      }
    });

    if (activityError) console.error("Error logging block activity", activityError);

    // Check and post welcome tweet if social block
    await checkAndPostWelcomeTweet(supabase, user.id, block.type, block.data);

    // Recompute score
    await scoreService.recomputeScore(user.id);

    return NextResponse.json({
      success: true,
      block,
    })

  } catch (error) {
    console.error('Update block error:', error)
    await captureApiError(error)
    return NextResponse.json(
      { error: 'Algo falló al actualizar el bloque' },
      { status: 500 }
    )
  }
})

// DELETE /api/blocks/[id] - eliminar bloque
export const DELETE = withApiMonitoring({ route: '/api/blocks/[id]', method: 'DELETE' }, async (
  request: NextRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const sessionClient = await createClient()

    const { data: { user }, error: authError } = await sessionClient.auth.getUser()

    if (authError || !user) {
      console.error('DELETE - Auth error:', authError)
      return NextResponse.json(
        { error: 'No autenticado' },
        { status: 401 }
      )
    }

    const scope = parseBlockSiteScope(request)
    if (!scope.success) {
      return NextResponse.json({ error: 'Sub-sitio inválido' }, { status: 400 })
    }

    const supabase = createServiceRoleClient()
    const blockId = params.id
    const subSiteId = scope.data

    // Primero verificar que existe y pertenece al usuario
    const lookup = supabase
      .from('blocks')
      .select('id, user_id, sub_site_id')
      .eq('id', blockId)
      .eq('user_id', user.id)
    const { data: existingBlock, error: fetchError } = await (
      subSiteId === null ? lookup.is('sub_site_id', null) : lookup.eq('sub_site_id', subSiteId)
    ).maybeSingle()

    if (fetchError) {
      console.error('DELETE - Fetch error:', fetchError)
      return NextResponse.json(
        { error: 'Error al verificar bloque' },
        { status: 500 }
      )
    }

    if (!existingBlock) {
      console.error('DELETE - Block not found or not owned by user')
      return NextResponse.json(
        { error: 'Bloque no encontrado' },
        { status: 404 }
      )
    }

    // Eliminar bloque
    const deletion = supabase
      .from('blocks')
      .delete()
      .eq('id', blockId)
      .eq('user_id', user.id)
    const { error: deleteError } = await (
      subSiteId === null ? deletion.is('sub_site_id', null) : deletion.eq('sub_site_id', subSiteId)
    )

    if (deleteError) {
      console.error('DELETE - Delete error:', deleteError)
      return NextResponse.json(
        { error: 'Error al eliminar bloque' },
        { status: 500 }
      )
    }

    const [ownerResult, siteResult] = await Promise.all([
      supabase.from('profiles').select('username').eq('id', user.id).maybeSingle(),
      existingBlock.sub_site_id
        ? supabase.from('sub_sites').select('slug').eq('id', existingBlock.sub_site_id).eq('user_id', user.id).maybeSingle()
        : Promise.resolve({ data: null as { slug?: string } | null }),
    ])
    await revalidatePublicProfile(ownerResult.data?.username, siteResult.data?.slug ?? null)

    // Recompute score
    await scoreService.recomputeScore(user.id);

    return NextResponse.json({
      success: true,
    })

  } catch (error) {
    console.error('DELETE - Catch error:', error)
    await captureApiError(error)
    return NextResponse.json(
      { error: 'Algo falló al eliminar el bloque' },
      { status: 500 }
    )
  }
})
