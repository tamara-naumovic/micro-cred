// Thin server-function wrapper. All runtime logic lives in verify-public.server.ts
// so that server-fn splitting cannot strip sibling helpers.
import { createServerFn } from "@tanstack/react-start";

export const verifyPublicCredentialOnChain = createServerFn({ method: "POST" })
  .inputValidator((d: { shareToken: string }) => {
    if (!d || typeof d.shareToken !== "string" || d.shareToken.length < 6) {
      throw new Error("Invalid input");
    }
    return { shareToken: d.shareToken };
  })
  .handler(async ({ data }) => {
    const { runPublicChainVerification } = await import("./verify-public.server");
    const result = await runPublicChainVerification(data.shareToken);
    // Best-effort Evaluation v2 evidence; never changes public verification behavior.
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.rpc("eval_v2_record_public_verification", { _token: data.shareToken });
    } catch { /* evaluation telemetry must not affect verification */ }
    return result;
  });
