// Runs before anything else (index.js). Gives web3.js, Anchor and Supabase what they expect
// from a browser: crypto (getRandomValues, subtle.digest), a global Buffer, and a full URL.
import 'react-native-url-polyfill/auto'
import { Buffer as BufferPackage } from 'buffer'
import { install } from 'react-native-quick-crypto'

install()

// Hermes doesn't honour Symbol.species for typed-array subclasses, so Buffer#subarray returns
// a plain Uint8Array there, and Anchor's account decoding (buffer-layout) then fails on
// `readUIntLE`. Make subarray return a Buffer again, for the global Buffer and for the
// `buffer` package that @solana/web3.js imports.
for (const B of new Set([global.Buffer, BufferPackage])) {
  if (!B || B.prototype.__showupSubarray) continue
  const subarray = Uint8Array.prototype.subarray
  B.prototype.subarray = function (begin, end) {
    const view = subarray.call(this, begin, end)
    Object.setPrototypeOf(view, B.prototype)
    return view
  }
  B.prototype.__showupSubarray = true
}
