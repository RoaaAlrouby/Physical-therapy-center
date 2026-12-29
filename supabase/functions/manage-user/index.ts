import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const token = request.headers.get('Authorization')?.replace('Bearer ', '')
    const { data: authData } = await admin.auth.getUser(token)
    if (!authData.user) return reply({ error: 'Unauthorized' }, 401)
    const { data: caller } = await admin.from('profiles').select('role').eq('id', authData.user.id).single()
    if (caller?.role !== 'admin') return reply({ error: 'Forbidden' }, 403)
    let { action, id, email, full_name } = await request.json()
    if (action === 'delete') {
      const { error } = await admin.auth.admin.deleteUser(id)
      if (error) return reply({ error: error.message }, 400)
      return reply({ success: true })
    }
    if (action === 'update') {
      const { data: targetProfile } = await admin.from('profiles').select('role').eq('id', id).single()
      const domains = { admin: 'admin.com', doctor: 'doc.com', reception: 'rec.com' }
      const expectedDomain = domains[targetProfile?.role as keyof typeof domains]
      if (expectedDomain) {
        const parts = String(email || '').trim().split('@')
        const username = parts[0]?.trim() || ''
        const enteredDomain = parts.length === 2 ? parts[1].trim().toLowerCase() : ''
        if (parts.length !== 2 || !username || /\s/.test(username) || enteredDomain !== expectedDomain) {
          return reply({ error: `البريد الإلكتروني يجب أن ينتهي بـ @${expectedDomain}` }, 400)
        }
        email = `${username}@${expectedDomain}`
      }
      const { error } = await admin.auth.admin.updateUserById(id, { email, user_metadata: { full_name } })
      if (error) return reply({ error: error.message }, 400)
      const { error: profileError } = await admin.from('profiles').update({ email, full_name }).eq('id', id)
      if (profileError) return reply({ error: profileError.message }, 400)
      return reply({ success: true })
    }
    return reply({ error: 'Invalid action' }, 400)
  } catch (error) { return reply({ error: error instanceof Error ? error.message : String(error) }, 400) }
})
