export default function manifest() {
  return {
    id: "/",
    name: "WebManager",
    short_name: "WebManager",
    description: "Manage clients, projects, payments and outreach.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#060913",
    theme_color: "#0d1020",
    icons: [192, 512].map((size) => ({
      src: "/webmanager-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
      purpose: "any maskable",
    })),
  };
}
