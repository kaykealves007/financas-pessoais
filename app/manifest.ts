import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Finanças Pessoais",
    short_name: "Finanças",
    description: "Controle de contas, cartões, orçamento, metas, investimentos e dívidas",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f5f7",
    theme_color: "#0e1116",
    lang: "pt-BR",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
