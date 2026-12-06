import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/AuthContext";
import TitleBar from "@/components/TitleBar";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0a14",
};

export const metadata: Metadata = {
  title: "MYouPrime | Premium Financial Dashboard",
  description: "Manage your bank accounts, credit cards, and loans in one beautiful place.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MYou Prime",
  },
  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className} style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
        <TitleBar />
        <AuthProvider>
          <div className="main-container" style={{ flex: 1 }}>
            {children}
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
