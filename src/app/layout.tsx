import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Admin Monitoring Dashboard",
  description: "Admin Telemetry & Monitoring Dashboard (Stateless / No Login)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="h-full bg-slate-50 antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
