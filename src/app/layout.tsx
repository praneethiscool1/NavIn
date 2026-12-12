import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegisterSW from "@/ui/RegisterSW";

export const metadata: Metadata = {
  title: "NavIn · Pearl Research Park",
  description: "3D indoor/outdoor navigation for Pearl Research Park, VIT Vellore",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, themeColor: "#1565c0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}<RegisterSW /></body></html>);
}
