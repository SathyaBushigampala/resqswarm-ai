import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResQSwarm AI | Autonomous Emergency Response & Supply Chain Logistics Swarm",
  description:
    "Intelligent Relief. Coordinated Response. Faster Recovery. Multi-agent emergency response, deterministic relief logistics, and automatic replanning platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-sky-200 selection:text-slate-900">
        <a href="#main-content" className="skip-link">
          Skip to main emergency operations content
        </a>
        {children}
      </body>
    </html>
  );
}
