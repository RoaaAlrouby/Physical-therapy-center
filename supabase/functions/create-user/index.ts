import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const token = request.headers.get('Authorization')?.replace('Bearer ', '')
    const { data: authData, error: authError } = await admin.auth.getUser(token)
    if (authError || !authData.user) return reply({ error: 'Unauthorized' }, 401)

    const { data: callerProfile } = await admin.from('profiles').select('role').eq('id', authData.user.id).single()
    if (callerProfile?.role !== 'admin') return reply({ error: 'Forbidden' }, 403)

    let { email, password, full_name, role, is_follow_up } = await request.json()
    if (!['admin', 'doctor', 'reception'].includes(role)) return reply({ error: 'Invalid role' }, 400)
    const domains = { admin: 'admin.com', doctor: 'doc.com', reception: 'rec.com' }
    const expectedDomain = domains[role as keyof typeof domains]
    const parts = String(email || '').trim().split('@')
    const username = parts[0]?.trim() || ''
    const enteredDomain = parts.length === 2 ? parts[1].trim().toLowerCase() : ''
    if (!username || !password) return reply({ error: 'البيانات المطلوبة ناقصة' }, 400)
    if (parts.length !== 2 || /\s/.test(username) || enteredDomain !== expectedDomain) {
      return reply({ error: `البريد الإلكتروني يجب أن ينتهي بـ @${expectedDomain}` }, 400)
    }
    email = `${username}@${expectedDomain}`

    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, role } })
    if (error) return reply({ error: error.message }, 400)

    const profileRow: Record<string, unknown> = { id: data.user.id, email, full_name, role }
    if (role === 'doctor') profileRow.is_follow_up = is_follow_up !== false
    const { error: profileError } = await admin.from('profiles').upsert(profileRow, { onConflict: 'id' })
    if (profileError) return reply({ error: profileError.message }, 500)
    return reply({ success: true, email })
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : String(error) }, 400)
  }
})
