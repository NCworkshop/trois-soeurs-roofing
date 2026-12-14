import type { Metadata } from "next";
import { Source_Sans_3 } from "next/font/google";
import type { ReactNode } from "react";
import { withBasePath } from "@/lib/base-path";
import { LocaleProvider } from "@/lib/i18n/client";
import { getI18n } from "@/lib/i18n/server";
import "./globals.css";

const sans = Source_Sans_3({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-source-sans",
});

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();

  return {
    title: t("meta.title"),
    description: t("meta.description"),
    icons: {
      icon: [
        { url: withBasePath("/favicon.svg"), type: "image/svg+xml" },
        { url: withBasePath("/favicon-32.png"), type: "image/png", sizes: "32x32" },
        { url: withBasePath("/favicon-16.png"), type: "image/png", sizes: "16x16" },
        { url: withBasePath("/favicon.ico") },
      ],
      apple: [{ url: withBasePath("/apple-touch-icon.png"), type: "image/png", sizes: "180x180" }],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const { locale, htmlLang } = await getI18n();

  return (
    <html lang={htmlLang}>
      <body className={`${sans.variable} bg-paper font-sans text-ink antialiased`}>
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
