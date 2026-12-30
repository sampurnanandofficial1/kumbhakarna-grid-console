import { createFileRoute } from "@tanstack/react-router";
import { PageScreen } from "../components/kumbha/pages";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:title", content: "Kumbhakarna | Grid-Edge Console" },
      {
        property: "og:description",
        content:
          "SIMULATED residential inverter restoration protection and behind-the-meter flexible demand (no export); no device or utility connection.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Kumbhakarna | Grid-Edge Console" },
      {
        name: "description",
        content:
          "A transparent simulation of residential inverter flexibility for distribution-grid reliability.",
      },
    ],
  }),
  component: () => <PageScreen page="overview" />,
});
