import { LumenWorkspace } from "@/components/LumenWorkspace";
import { getTutorService } from "@/lib/tutor/tutor-service";

export const dynamic = "force-dynamic";

async function loadInitialProviders() {
  const backendUrl = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");
  if (backendUrl) {
    try {
      const res = await fetch(`${backendUrl}/api/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          providers?: {
            geminiConfigured: boolean;
            geminiModel: string;
          };
        };
        if (data.providers) {
          return data.providers;
        }
      }
    } catch {
      // Fall back to local environment inspection if standalone backend is still starting
    }
  }
  return getTutorService().getProviderStatus();
}

export default async function HomePage() {
  const providers = await loadInitialProviders();
  return <LumenWorkspace initialProviders={providers} />;
}
