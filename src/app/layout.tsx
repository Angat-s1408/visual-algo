import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LUMEN — Interactive Binary Search Learning Companion",
  description:
    "Teach, Don't Tell. Guided Socratic Binary Search learning companion.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FFFFFF] text-[#202124] antialiased selection:bg-[#4A1028]/15 selection:text-[#4A1028]">
        {children}
      </body>
    </html>
  );
}
