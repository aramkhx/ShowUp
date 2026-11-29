// Temporary stack check (removed once the real screens land): proves web3.js, Anchor, the
// shared IDL and PDAs, Supabase and the ticket-key crypto all run on React Native.
import { createClient } from '@supabase/supabase-js'
import { keyFromSignature } from '@showup/shared/ticket/key'
import bs58 from 'bs58'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { showup } from '@/constants/showup'
import { fetchConfig } from './program'

type Line = { label: string; ok: boolean; detail: string }

export function StackCheck() {
  const [lines, setLines] = useState<Line[]>([])
  useEffect(() => {
    const add = (l: Line) => setLines((prev) => [...prev, l])
    ;(async () => {
      try {
        const c = await fetchConfig()
        add({
          label: 'Anchor: devnet Config',
          ok: true,
          detail: `fee ${c.feeBps / 100}%, admin ${c.admin.toBase58().slice(0, 4)}…`,
        })
      } catch (e) {
        add({ label: 'Anchor: devnet Config', ok: false, detail: String((e as Error)?.message ?? e) })
      }
      try {
        const sb = createClient(showup.supabaseUrl, showup.supabaseAnonKey, { auth: { persistSession: false } })
        const { count, error } = await sb.from('events').select('event_pda', { count: 'exact', head: true })
        if (error) throw new Error(error.message)
        add({ label: 'Supabase: events', ok: true, detail: `${count} rows` })
      } catch (e) {
        add({ label: 'Supabase: events', ok: false, detail: String((e as Error)?.message ?? e) })
      }
      try {
        const kp = await keyFromSignature(new Uint8Array(64).fill(7))
        add({ label: 'Ticket key (SHA-256 + ed25519)', ok: true, detail: bs58.encode(kp.publicKey).slice(0, 8) + '…' })
      } catch (e) {
        add({ label: 'Ticket key (SHA-256 + ed25519)', ok: false, detail: String((e as Error)?.message ?? e) })
      }
    })()
  }, [])
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontWeight: 'bold', fontSize: 18 }}>ShowUp stack check</Text>
      {lines.map((l) => (
        <Text key={l.label} testID={`check-${l.ok ? 'ok' : 'fail'}`}>
          {l.ok ? '✓' : '✗'} {l.label}: {l.detail}
        </Text>
      ))}
    </View>
  )
}
