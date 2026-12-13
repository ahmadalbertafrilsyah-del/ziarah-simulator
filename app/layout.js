import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import AppInstall from "@/components/AppInstall";

export const metadata = {
  title: "Ziarah Walisongo | Perjalanan Vespa",
  description: "Pilih teman perjalanan, jelajahi peta Indonesia, dan temukan cerita di setiap persinggahan.",
  applicationName: "Ziarah Walisongo",
  appleWebApp: { capable: true, title: "Ziarah Walisongo", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport = {
  themeColor: "#1f4a3a",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) { return <html lang="id"><body>{children}<AppInstall /></body></html>; }
