import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { Suspense } from "react";

import { Loading } from "@/components/auth/loading";
import { CommandPalette } from "@/components/command-palette";
import { Toaster } from "@/components/ui/sonner";
import { VersionBadge } from "@/components/version-badge";
import { siteConfig } from "@/config";
import { LocalWorkspaceProvider } from "@/providers/local-workspace-provider";
import { ModalProvider } from "@/providers/modal-provider";

import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = siteConfig;

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const appVersion = process.env.APP_VERSION || "dev";

  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <Suspense fallback={<Loading />}>
            <LocalWorkspaceProvider>
              <Toaster closeButton richColors />
              <ModalProvider />
              <CommandPalette />
              {children}
              <VersionBadge initialVersion={appVersion} />
            </LocalWorkspaceProvider>
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
