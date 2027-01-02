import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
export const viewport = { themeColor: "#0d1020", viewportFit: "cover" };
export const metadata = {
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: "/webmanager-180.png",
  },
  appleWebApp: {
    capable: true,
    title: "WebManager",
    statusBarStyle: "default",
  },
  title: "WebManager • Client workspace",
  description: "Projects, tasks, payments and website renewals",
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
