import { describe, expect, it } from "vitest";
import { audienceSizeText, audienceText, deliveryProgress, explainAnnouncementFailure } from "./announcements";

describe("announcements", () => {
  it("describes the audience and its size in Portuguese", () => {
    expect(audienceText({ audience: "plan", planKeys: ["pro", "plus"], tenantIds: [], includeSuspended: true }, { pro: "Pro" })).toBe("Planos Pro, plus · inclui suspensas");
    expect(audienceText({ audience: "all_active", planKeys: [], tenantIds: [], includeSuspended: true })).toBe("Todas as empresas ativas");
    expect(audienceSizeText({ companies: 1, emails: 2 })).toBe("2 e-mails para 1 empresa");
  });

  it("counts failed deliveries as finished in the progress", () => {
    expect(deliveryProgress({ recipients: 0, sent: 0, failed: 0, pending: 0 })).toBe(0);
    expect(deliveryProgress({ recipients: 3, sent: 1, failed: 1, pending: 1 })).toBe(67);
  });

  it("explains an audience that changed since the confirmation", () => {
    const failure = explainAnnouncementFailure({ ok: false, error: "Conflito", detail: "the audience changed: it now has 4 e-mail(s) in 3 company(ies), not 5" });
    expect(failure.error).toBe("O público mudou: agora são 4 e-mail(s) em 3 empresa(s). Confira e confirme de novo.");
  });
});
