import { Mark } from "../ui/Mark.js";
import { Stamp } from "../ui/Stamp.js";
import { Ticket } from "../ui/Ticket.js";

/** 1600×900 cover for the fest page and social cards. Not linked; rendered for screenshots. */
export default function Cover() {
  return (
    <div className="cover">
      <div className="cover-l">
        <div className="wordmark" style={{ fontSize: 30, gap: 14 }}>
          <Mark size={38} />
          BOUNCER
        </div>
        <h1 className="display" style={{ fontSize: 118 }}>
          Roles that
          <br />
          survive <span className="ink">Q-Day.</span>
        </h1>
        <p className="cover-sub">
          Discord roles that only a post-quantum ML-DSA-87 key can open. Every pass checked on QoreChain by <span className="mono ink">pqcVerify</span>.
        </p>
      </div>
      <div className="cover-r">
        <Ticket
          t={{
            server: "Q-Day Lounge",
            role: { name: "quantum-safe", color: 0xd7ff3a },
            user: "963498498781753395",
            account: "0x68e5bc90e79fdb8a084b20161047939e1104950d",
            keyHash: "0x39550c4a4a44d709dcc1f90966425956509550117ebfacf7b116c2869891f834",
            issued: "block 10923016",
            seed: "0x39550c4a4a44d709dcc1f90966425956509550117ebfacf7b116c2869891f834",
          }}
        />
        <div className="cover-stamp">
          <Stamp seed="0xc3d70787f949571efc7e6ca89007d8ab55735dc17644b15f020cfecb0f7f8a56" color="#d7ff3a" size={210} />
        </div>
      </div>
    </div>
  );
}
