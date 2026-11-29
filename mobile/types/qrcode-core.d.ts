// Types for qrcode's pure-JS core encoder (the package's own types cover only its entry).
declare module 'qrcode/lib/core/qrcode' {
  import type { QRCode, QRCodeOptions } from 'qrcode'
  const core: { create(text: string, options?: QRCodeOptions): QRCode }
  export default core
}
