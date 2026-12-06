import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Waste Collection and Monitoring System",
  description: "Collection schedules, service routes, and operations for cleaner communities.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
