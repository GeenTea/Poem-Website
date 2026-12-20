import type { Metadata } from "next";
import Header from "@/components/layout/Header";
import { getCurrentUser } from "@/lib/auth";
import {Inter, Roboto} from 'next/font/google'
import Footer from "@/components/layout/Footer";
import { getPreferences } from "@/lib/preferences";
import "./globals.css";


const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter" });
const roboto = Roboto({
  subsets: ["latin", "cyrillic"],
  weight: ["700"],
  variable: "--font-roboto",
});

export const metadata: Metadata = {
  title: "Poem Nest",
  description: "Write, publish and discuss original poetry.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // User and appearance settings (theme, poem size) are read in parallel
  const [user, { theme, poemSize }] = await Promise.all([getCurrentUser(), getPreferences()]);

  // The server sets data-theme and data-poem-size so the page arrives in the right theme with no flash
  return (
    <html
      lang="ru"
      className={`${inter.variable} ${roboto.variable}`}
      data-theme={theme}
      data-poem-size={poemSize}
    >

      <body>
        <Header user={user}></Header>
        {children}
        <Footer></Footer>
      </body>
    </html>
  );
}
