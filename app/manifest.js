// Web app manifest: lets phones install the game to the home screen and
// open it full screen like a regular app.
export default function manifest() {
  return {
    id: "/",
    name: "Ziarah Walisongo — Simulator Perjalanan Vespa",
    short_name: "Ziarah Walisongo",
    description: "Naik Vespa berdua menyusuri jejak sembilan wali di tanah Jawa, sambil belajar teladan, adab ziarah, dan aman berkendara.",
    lang: "id",
    start_url: "/?source=app",
    scope: "/",
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    orientation: "any",
    background_color: "#14281f",
    theme_color: "#1f4a3a",
    categories: ["games", "education", "travel"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
