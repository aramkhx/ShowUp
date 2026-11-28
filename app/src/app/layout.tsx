import type { Metadata, Viewport } from "next";
import { SiteNav } from "@/components/ui/Nav";
import { Providers } from "@/lib/wallet/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShowUp",
  description:
    "Say you'll come. Then come. RSVP with a small USDC deposit; show up and get it back plus a share of the no-shows'.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0F0E2A",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <SiteNav />
          {children}
        </Providers>
      </body>
    </html>
  );
}
