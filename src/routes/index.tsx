import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    // For now, redirect everyone to dashboard
    // In the future, we can check user role and redirect admins to /admin
    throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "AI Call Assistant" },
      {
        name: "description",
        content: "Monitor AI phone calls, recordings and transcripts from Vapi.",
      },
      { property: "og:title", content: "AI Call Assistant" },
      {
        property: "og:description",
        content: "Monitor AI phone calls, recordings and transcripts from Vapi.",
      },
    ],
  }),
});
