import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Finanças Pessoais",
    short_name: "Finanças",
    description: "Controle de contas, cartões, orçamento, metas, investimentos e dívidas",
    start_url: "/?origem=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0e1116",
    theme_color: "#0e1116",
    lang: "pt-BR",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Lançamentos", url: "/lancamentos", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Contas e cartões", url: "/contas", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Relatórios", url: "/relatorios", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
