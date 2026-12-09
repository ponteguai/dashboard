import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { ptBR } from "@clerk/localizations";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";

export const viewport: Viewport = { themeColor: "#0f766e" };

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: { default: "Ponteguai", template: "%s · Ponteguai" },
  description: "Ponteguai: catálogo, pedidos, envios, lojas e pagamentos.",
  applicationName: "Ponteguai",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <ClerkProvider
      localization={ptBR}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      appearance={{ variables: { colorPrimary: "#0f766e", borderRadius: "0.625rem" } }}
    >
      <html lang="pt-BR" className="h-full antialiased">
        <body className="min-h-full">
          {children}
          <Toaster />
        </body>
      </html>
    </ClerkProvider>
  );
}
