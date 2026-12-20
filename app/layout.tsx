import type { Metadata, Viewport } from "next";
import { Inter, Noto_Nastaliq_Urdu } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const urdu = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  weight: ["400", "700"],
  variable: "--font-urdu",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Meter Ka Sach — Check your electricity bill",
  description:
    "Photograph your Pakistani electricity bill. We check the maths, prove any overcharge, and write the complaint.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FAF6EF",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ur" dir="ltr" className={`${inter.variable} ${urdu.variable}`}>
      <head>
        {/* Runs before first paint so later visits only see the 150ms fade. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(window.sessionStorage.getItem('mks-intro-seen')==='1'){document.documentElement.setAttribute('data-intro-seen','1');}}catch(e){}`,
          }}
        />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
