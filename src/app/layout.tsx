
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./spatial.css";
import "./dark.css";
import { SessionGuard } from "@/components/SessionGuard";

export const metadata: Metadata = {
  title: "Heisenberg | The Art of Execution",
  description:
    "A private command center for goals, research, decisions, and accountability.",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#171c23",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}<SessionGuard /></body>
    </html>
  );
}
