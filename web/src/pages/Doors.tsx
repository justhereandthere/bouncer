import { useEffect, useState } from "react";
import { REGISTRY, explorerAddress } from "../lib/chain.js";
import { ago, roleColor, short } from "../lib/format.js";
import { census, type DoorRow, type PassRow } from "../lib/read.js";
import { Shell } from "../ui/Shell.js";

type Info = { name: string | null; icon: string | null; role: { name: string; color: number } | null };

export default function Doors() {
  const [data, setData] = useState<{ doors: DoorRow[]; passes: PassRow[] } | null>(null);
  const [info, setInfo] = useState<Record<string, Info>>({});

  useEffect(() => {
    census()
      .then((d) => {
        setData(d);
        for (const door of d.doors) {
          const g = door.guild.toString();
          fetch(`/api/door?g=${g}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((x) => x && setInfo((m) => ({ ...m, [g]: { name: x.guild?.name ?? null, icon: x.guild?.icon ?? null, role: x.role } })))
            .catch(() => {});
        }
      })
      .catch(() => setData({ doors: [], passes: [] }));
  }, []);

  return (
    <Shell here="doors">
      <section className="wrap" style={{ paddingTop: 56 }}>
        <span className="kicker">Door list</span>
        <h1 className="display flow-title">Every door, every pass.</h1>
        <p className="lede">
          Read from{" "}
          <a href={explorerAddress(REGISTRY)} target="_blank" rel="noreferrer">
            BouncerRegistry
          </a>{" "}
          as this page loads. Nothing here comes from our database, because there isn't one.
        </p>
        <div className="doors">
          {data === null && <p className="muted">Reading the registry…</p>}
          {data?.doors.length === 0 && <p className="muted">No doors yet.</p>}
          {data?.doors.map((d) => {
            const g = d.guild.toString();
            const i = info[g];
            const passes = data.passes.filter((p) => p.guild === d.guild);
            const standing = passes.filter((p) => p.why === 0).length;
            const last = passes[0];
            return (
              <a key={g} className="door-card panel" href={`/door/${g}`}>
                <div className="guild">
                  {i?.icon ? <img src={i.icon} alt="" /> : <span className="guild-fallback">{(i?.name ?? "?").slice(0, 1)}</span>}
                  <div>
                    <div className="guild-name" style={{ fontSize: 20 }}>{i?.name ?? `Server ${short(g, 6, 4)}`}</div>
                    {i?.role && (
                      <span className="chip" style={{ ["--role" as string]: roleColor(i.role.color), marginTop: 6 }}>
                        <i />@{i.role.name}
                      </span>
                    )}
                  </div>
                </div>
                <dl className="door-mini">
                  <div><dt>Rule</dt><dd>ML-DSA-87{d.gate.minQor ? ` + ${d.gate.minQor} QOR` : ""}</dd></div>
                  <div><dt>Standing</dt><dd>{standing} / {passes.length}</dd></div>
                  <div><dt>Last pass</dt><dd>{last ? ago(last.pass.issuedAt) : "–"}</dd></div>
                </dl>
              </a>
            );
          })}
        </div>
      </section>
    </Shell>
  );
}
