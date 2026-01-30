import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "EvalOps Studio",
  description: "LLM and RAG reliability, from trace to gate."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-50">
        {children}
      </body>
    </html>
  );
}

