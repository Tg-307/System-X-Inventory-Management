import "./globals.css";
export const metadata = {
  title: "System X · Inventory operations",
  description:
    "Track inventory and post stock movements across three simulated facilities.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
