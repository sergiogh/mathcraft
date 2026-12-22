import "./globals.css";
import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "MathQuest", template: "%s · MathQuest" },
  description: "Entrenamiento diario de matemáticas",
  robots: { index: false, follow: false },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "MathQuest", statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#3730a3" };

// Applies saved display preferences before paint (no flash). Static string, no user data.
const PREFS = `try{var p=JSON.parse(localStorage.getItem("mq_prefs")||"{}");var d=document.documentElement;if(p.text)d.dataset.text=p.text;if(p.motion)d.dataset.motion=p.motion}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head><script dangerouslySetInnerHTML={{ __html: PREFS }} /></head>
      <body>{children}</body>
    </html>
  );
}
