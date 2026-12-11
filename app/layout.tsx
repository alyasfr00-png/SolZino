import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { RefCapture } from "@/components/RefCapture";
import { Splash } from "@/components/Splash";
import { Providers } from "./providers";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Solzino | On-Chain Solana Jackpot Casino",
  description: "One pot, one winner. Your chance is your share.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Splash />
        <Providers>
          <RefCapture />
          {children}
        </Providers>
      </body>
    </html>
  );
}
