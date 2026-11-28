import { useEffect, useState } from "react";

export type PublicConfig = { invite: string; demo: string };

let cache: Promise<PublicConfig | null> | undefined;

export function useConfig() {
  const [cfg, setCfg] = useState<PublicConfig | null>(null);
  useEffect(() => {
    cache ??= fetch("/api/config")
      .then((r) => (r.ok ? (r.json() as Promise<PublicConfig>) : null))
      .catch(() => null);
    cache.then(setCfg);
  }, []);
  return cfg;
}
