import { Stamp } from "./Stamp.js";
import { roleColor, short } from "../lib/format.js";

export type TicketData = {
  server: string;
  role?: { name: string; color: number } | null;
  user: string;
  account: string;
  keyHash?: string;
  issued?: string;
  seed: string;
};

/** A door pass, printed. */
export function Ticket({ t, land = false }: { t: TicketData; land?: boolean }) {
  return (
    <article className="ticket" aria-label={`Door pass for ${t.server}`}>
      <div className="main">
        <div className="t-brand">
          <span>BOUNCER · DOOR PASS</span>
        </div>
        <div className="t-name">{t.server}</div>
        {t.role && (
          <span className="t-role" style={{ ["--role" as string]: roleColor(t.role.color) }}>
            <i />@{t.role.name}
          </span>
        )}
        <dl>
          <div>
            <dt>Discord user</dt>
            <dd>{t.user}</dd>
          </div>
          <div>
            <dt>Account</dt>
            <dd>{short(t.account, 10, 8)}</dd>
          </div>
          {t.keyHash && (
            <div>
              <dt>ML-DSA-87 key</dt>
              <dd>{short(t.keyHash, 10, 6)}</dd>
            </div>
          )}
          {t.issued && (
            <div>
              <dt>Issued</dt>
              <dd>{t.issued}</dd>
            </div>
          )}
        </dl>
      </div>
      <div className="stub">
        <Stamp seed={t.seed} color="#0e0d0b" land={land} />
        <span className="stub-net">diana testnet</span>
      </div>
    </article>
  );
}
