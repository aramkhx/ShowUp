const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

// @anchor-lang/core's browser build mentions `fs` (only for NodeWallet, which the app never
// uses). Give it an empty module, as the web app does with its Turbopack alias.
//
// Libraries that must exist once in the bundle (PublicKey/BN instance checks): resolve them
// from this app even when imported from @showup/shared, which pnpm links with its own copy.
const SINGLETONS = ['@solana/web3.js', 'bn.js', 'tweetnacl', 'bs58']
const appOrigin = path.join(__dirname, 'package.json')
const resolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'fs') return { type: 'empty' }
  const resolve = resolveRequest ?? context.resolveRequest
  if (SINGLETONS.some((m) => moduleName === m || moduleName.startsWith(m + '/'))) {
    return resolve({ ...context, originModulePath: appOrigin }, moduleName, platform)
  }
  return resolve(context, moduleName, platform)
}

module.exports = config
