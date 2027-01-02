import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jewish History Quiz",
    short_name: "Квиз",
    description:
      "Командный квиз по еврейской истории: войдите в комнату по коду, отвечайте с телефона и следите за счётом.",
    start_url: "/quiz-night/play",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#faf8f4",
    theme_color: "#132030",
    lang: "ru",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192-maskable.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
