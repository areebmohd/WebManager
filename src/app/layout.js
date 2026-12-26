import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
export const metadata = {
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
