import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smokey's Discord Bot",
  description: "Moderation dashboard for Smokey's Discord Bot",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <header className="topbar">
            <div className="brand">
              <span className="brand-mark">S</span>
              <div>
                <strong>Smokey&apos;s Discord Bot</strong>
                <p>Moderation control panel</p>
              </div>
            </div>
          </header>
          <main className="content">{children}</main>
        </div>
      </body>
    </html>
  );
}
