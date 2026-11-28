// Stand-in for Node built-ins in browser bundles. @anchor-lang/core's browser build
// references `fs` inside NodeWallet.local(), which the app never calls.
const empty = {};
export default empty;
