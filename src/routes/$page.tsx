import { createFileRoute, notFound } from "@tanstack/react-router";
import { PageScreen } from "../components/kumbha/pages";
import { getPageTitle, isPageId } from "../lib/page-ids";

function Pending() {
  return (
    <main className="page-container">
      <div className="skeleton-title" />
      <div className="skeleton-card" />
    </main>
  );
}

function PageRoute() {
  const { page } = Route.useParams();
  if (!isPageId(page)) throw notFound();
  return <PageScreen page={page} />;
}

export const Route = createFileRoute("/$page")({
  ssr: false,
  pendingComponent: Pending,
  head: ({ params }) => ({
    meta: [
      { property: "og:title", content: "Kumbhakarna | " + getPageTitle(params.page) },
      {
        property: "og:description",
        content:
          "SIMULATED residential inverter restoration protection and behind-the-meter flexible demand (no export); no device or utility connection.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Kumbhakarna | " + getPageTitle(params.page) },
      { name: "description", content: "Kumbhakarna Grid-Edge Console prototype." },
    ],
  }),
  component: PageRoute,
});
