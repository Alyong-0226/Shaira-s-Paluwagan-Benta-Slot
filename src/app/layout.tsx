import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import { ServiceWorker } from "@/components/pwa/service-worker";
import { ToastProvider } from "@/components/ui/toast";
import { StoreProvider } from "@/lib/store";
import "./globals.css";

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Shaira's Paluwagan and Benta Slot", template: "%s · Shaira's Paluwagan" },
  description: "Admin-only Paluwagan and Benta Slot management.",
  applicationName: "Shaira's Paluwagan and Benta Slot",
  appleWebApp: { capable: true, title: "Shaira's", statusBarStyle: "default" },
  robots: { index: false, follow: false },
  icons: { apple: "/pwa/apple-180.png" },
};

export const viewport: Viewport = {
  themeColor: "#55BCEB",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${roboto.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ToastProvider>
          <StoreProvider>
            {children}
            <ServiceWorker />
          </StoreProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
