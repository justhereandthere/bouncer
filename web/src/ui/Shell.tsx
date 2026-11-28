import type { ReactNode } from "react";
import { DEMO_VIDEO, REGISTRY, RELAYER_QOR, explorerAddress } from "../lib/chain.js";
import { Mark } from "./Mark.js";

export const REPO = "https://github.com/justhereandthere/bouncer";

export function Shell({ children, here }: { children: ReactNode; here?: string }) {
  const cur = (p: string) => (here === p ? { "aria-current": "page" as const } : {});
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <a className="wordmark" href="/" aria-label="Bouncer home">
            <Mark />
            BOUNCER
          </a>
          <nav className="nav" aria-label="Main">
            <a href="/#how" className="hide-sm">How it works</a>
            <a href="/doors" {...cur("doors")}>Door list</a>
            <a href="/lab" {...cur("lab")}>Forgery lab</a>
            <a href={REPO} className="hide-sm">Code</a>
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="foot">
        <div className="wrap">
          <div>
            <a className="wordmark" href="/" style={{ marginBottom: 12 }}>
              <Mark />
              BOUNCER
            </a>
            <p style={{ maxWidth: 380, margin: "10px 0 0" }}>
              Discord roles that only a post-quantum key can open. Built on the QoreChain diana testnet for Build Before Q-Day. Open source under MIT.
            </p>
          </div>
          <div>
            <h4>On chain</h4>
            <ul>
              <li>
                Registry{" "}
                <a className="addr" href={explorerAddress(REGISTRY)} target="_blank" rel="noreferrer">
                  {REGISTRY}
                </a>
              </li>
              <li>
                Relayer{" "}
                <a className="addr" href={explorerAddress(RELAYER_QOR)} target="_blank" rel="noreferrer">
                  {RELAYER_QOR}
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h4>More</h4>
            <ul>
              <li><a href={DEMO_VIDEO}>Demo video</a></li>
              <li><a href={REPO}>Source code</a></li>
              <li><a href={`${REPO}/blob/main/docs/THREAT_MODEL.md`}>Threat model</a></li>
              <li><a href="/lab">Forgery lab</a></li>
              <li><a href="https://build.qorechain.io/p/bouncer">Build Before Q-Day</a></li>
            </ul>
          </div>
        </div>
      </footer>
    </>
  );
}
