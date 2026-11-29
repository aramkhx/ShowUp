// Runs before anything else (index.js). Gives web3.js, Anchor and Supabase what they expect
// from a browser: crypto (getRandomValues, subtle.digest), a global Buffer, and a full URL.
import 'react-native-url-polyfill/auto'
import { install } from 'react-native-quick-crypto'

install()
