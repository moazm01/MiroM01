import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Suspense } from "react";

import { Loading } from "@/components/auth/loading";
import { Toaster } from "@/components/ui/sonner";
import { siteConfig } from "@/config";
import { LocalWorkspaceProvider } from "@/providers/local-workspace-provider";
import { ModalProvider } from "@/providers/modal-provider";

import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = siteConfig;

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <Suspense fallback={<Loading />}>
            <LocalWorkspaceProvider>
              <Toaster closeButton richColors />
              <ModalProvider />
              {children}
            </LocalWorkspaceProvider>
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
