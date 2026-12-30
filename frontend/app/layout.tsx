import "@fontsource-variable/manrope";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/600.css";
import "leaflet/dist/leaflet.css";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./globals.css";
import "./editorial.css";
import "./workspace.css";
import "./atlas.css";
import Shell from "../components/Shell";
export const metadata = {
  title: "VromonAI · Discover Bangladesh",
  description: "Plan your journey across Bangladesh",
  manifest: "/manifest.webmanifest",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
