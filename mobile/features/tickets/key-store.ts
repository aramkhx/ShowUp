// Ticket keys on the phone: cached in the Android Keystore through expo-secure-store, one
// per event and wallet. The web app caches the same key in IndexedDB; both re-derive it by
// signing the same message, so losing the cache only costs one signature.
import bs58 from 'bs58'
import * as SecureStore from 'expo-secure-store'
import nacl from 'tweetnacl'

// SecureStore keys may only hold letters, digits, ".", "-" and "_"; base58 fits.
const storeKey = (event: string, wallet: string) => `ticket.${event}.${wallet}`

export async function loadTicketKey(event: string, wallet: string): Promise<nacl.SignKeyPair | null> {
  try {
    const secret = await SecureStore.getItemAsync(storeKey(event, wallet))
    return secret ? nacl.sign.keyPair.fromSecretKey(bs58.decode(secret)) : null
  } catch {
    return null
  }
}

export async function saveTicketKey(event: string, wallet: string, key: nacl.SignKeyPair): Promise<void> {
  try {
    await SecureStore.setItemAsync(storeKey(event, wallet), bs58.encode(key.secretKey))
  } catch {
    /* the key can always be re-derived by signing again */
  }
}
