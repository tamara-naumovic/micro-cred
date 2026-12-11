import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Called every minute by the scheduler. Authorized by the dedicated scheduler secret
// (Authorization: Bearer <secret>), never by the publishable key.
export const Route = createFileRoute("/api/public/hooks/process-chain-anchors")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        try {
          const { runChainWorker } = await import("@/lib/chain/queue.server");
          const summary = await runChainWorker({ maxSubmits: 10, budgetMs: 35_000 });
          return Response.json({ ok: true, ...summary });
        } catch (e) {
          console.error("[process-chain-anchors]", (e as Error).message);
          return Response.json({ ok: false, error: "Worker run failed" }, { status: 500 });
        }
      },
    },
  },
});
