"use client";
/* Design kit · List rows (Dec 15, Oliver: "I don't know how to call these components… gather all in one… improve and apply for all").
 * Left of each pair = the row as built today (real class names, so it looks exactly like the app).
 * Right = the same content as ONE shared ListRow, in the look picked at the top (A card · B inset · C open). */
import { useState, type ReactNode } from "react";
import { Avatar, Button, LeftMenu, ListCard, ListRow, Segmented, SettingRow, Switch, Tag, TopBar, type ListLook } from "@/components/kit";

const LOOKS: { value: ListLook; label: string; note: string }[] = [
  { value: "card", label: "A · Card", note: "White card, hairline full width between rows. Closest to today." },
  { value: "inset", label: "B · Inset", note: "White card, hairline starts at the name (after the photo), like iPhone Settings." },
  { value: "open", label: "C · Open", note: "No card, hairlines on the page, like Settings rows today. Lightest." },
];

function Pair({ name, where, uses, problem, before, after }: { name: string; where: string; uses: string; problem: string; before: ReactNode; after: ReactNode }) {
  return (
    <section className="kr-pair" data-testid="kr-pair">
      <div className="kr-pair-h">
        <h2 className="kr-name">{name}</h2>
        <p className="cap">{where} · {uses}</p>
        <p className="cap kr-problem">{problem}</p>
      </div>
      <div className="kr-cols">
        <div className="kr-col"><div className="kr-lbl">Today</div>{before}</div>
        <div className="kr-col"><div className="kr-lbl kr-new">New ListRow</div>{after}</div>
      </div>
    </section>
  );
}

export default function RowsBoard() {
  const [look, setLook] = useState<ListLook>("card");
  const [on, setOn] = useState(true);
  const [picked, setPicked] = useState("");
  const note = LOOKS.find((l) => l.value === look)!.note;
  const tap = (s: string) => () => setPicked(s);

  return (
    <div className="app">
      <LeftMenu active="Today" salonInitials="MN" me="M" />
      <div className="col">
        <TopBar title="List rows" fact="design kit" back={{ href: "/kit", label: "Design kit" }} />
        <main className="kr-main">
          {/* Summary first */}
          <section className="kr-sum" data-testid="kr-summary">
            <h1 className="h1">List rows</h1>
            <p className="kr-lead">A <b>list row</b> is one line inside a list: a name on the left, a grey line under it, and a value on the right ($, time, a tag). A <b>list card</b> is the white box that holds the rows.</p>
            <ul className="kr-facts">
              <li><b>Today:</b> 1 shared piece (<code>Row</code>) used in 8 places, plus 95 hand-made rows, 69 receipt lines, 88 Settings rows and about 50 one-off row styles.</li>
              <li><b>Proposal:</b> ONE <code>ListRow</code> for every role (desk, tech, owner, client page): photo or icon · name · grey line · value · one action.</li>
              <li><b>Fixes:</b> grey line always under the name (never under the photo), money lined up on the right, name weight 500, one card style, tip and totals as row kinds instead of their own cards.</li>
            </ul>
            <div className="kr-pick">
              <span className="cap">Look for the new row</span>
              <Segmented label="Look" value={look} onChange={setLook} options={LOOKS.map((l) => ({ value: l.value, label: l.label }))} />
              <span className="cap" data-testid="kr-look-note">{note}</span>
            </div>
            {picked && <p className="cap" data-testid="kr-tapped">Tapped: {picked}</p>}
          </section>

          <Pair name="Ticket lines + tip" where="Tech phone · ticket" uses="your screenshot"
            problem="Two different cards: the tip is its own card with a huge number and no label beside it. Long service names push the price to the middle."
            before={<>
              <h3 className="tk-h">Yours</h3>
              <div className="group"><div className="row"><span className="g"><b style={{ fontWeight: 500 }}>Deluxe spa pedicure + Gel polish change</b><span className="tk-who">From the desk</span></span><span className="num">$73.00</span></div></div>
              <h3 className="tk-h">Your tip</h3>
              <div className="group"><div className="row"><span className="g"><b className="num tk-tip">$15.00</b><span className="cap" style={{ display: "block" }}>$15.00 cash</span></span></div></div>
            </>}
            after={<ListCard look={look} title="Yours">
              <ListRow title="Deluxe spa pedicure + Gel polish change" meta="From the desk" value="$73.00" />
              <ListRow title="Your tip" meta="Cash" value="$15.00" kind="hero" />
            </ListCard>} />

          <Pair name="Staff" where="Today · staff list" uses="your 2nd screenshot"
            problem="The photo sits inside the name, so 'Tech · invite waiting' falls under the photo and the rows look ragged."
            before={<div className="group">
              {[["Lan Nguyen", "Owner", ""], ["Mai Tran", "Manager · invite waiting", "Out 4:03 PM"], ["Calvin", "Tech", "in"]].map(([n, s, r]) => (
                <div className="row m" key={n}><span className="g"><span style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar name={n} /><b style={{ fontWeight: 600 }}>{n}</b></span><span className="cap">{s}</span></span>
                  {r === "in" ? <Tag tone="jade">In since 8:51 AM</Tag> : r ? <span className="cap">{r}</span> : null}</div>
              ))}
            </div>}
            after={<ListCard look={look}>
              <ListRow lead={<Avatar name="Lan Nguyen" />} title="Lan Nguyen" meta="Owner" onClick={tap("Lan Nguyen")} />
              <ListRow lead={<Avatar name="Mai Tran" />} title="Mai Tran" meta="Manager · invite waiting" tone="wait" value={<span className="cap">Out 4:03 PM</span>} onClick={tap("Mai Tran")} />
              <ListRow lead={<Avatar name="Calvin" />} title="Calvin" meta="Tech" value={<Tag tone="jade">In since 8:51 AM</Tag>} trail={<Button size="sm" onClick={tap("Clock out Calvin")}>Clock out</Button>} />
            </ListCard>} />

          <Pair name="Checkout ticket" where="Desk · checkout ticket" uses="services + totals"
            problem="Services are rows in a card, totals are bare receipt lines below with other sizes and weights. Two styles on one ticket."
            before={<>
              <div className="group">
                <div className="row"><div className="av">K</div><div className="grow"><div style={{ fontWeight: 600 }}>Gel manicure</div><div className="cap">Kim · 45 min</div></div><span className="num" style={{ fontWeight: 600 }}>$45.00</span><Button variant="ghost" size="sm" aria-label="Remove">✕</Button></div>
                <div className="row"><div className="av">T</div><div className="grow"><div style={{ fontWeight: 600 }}>Spa pedicure</div><div className="cap">Tuan · 50 min</div></div><span className="num" style={{ fontWeight: 600 }}>$55.00</span><Button variant="ghost" size="sm" aria-label="Remove">✕</Button></div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 12 }}>
                <div className="line"><span>Subtotal</span><span>$100.00</span></div>
                <div className="line fade"><span>Discount 10%</span><span>−$10.00</span></div>
                <div className="line" style={{ fontSize: 18, fontWeight: 700 }}><span>Total</span><span>$90.00</span></div>
              </div>
            </>}
            after={<ListCard look={look}>
              <ListRow lead={<Avatar name="Kim" />} title="Gel manicure" meta="Kim · 45 min" value="$45.00" trail={<Button variant="ghost" size="sm" aria-label="Remove Gel manicure">✕</Button>} />
              <ListRow lead={<Avatar name="Tuan" />} title="Spa pedicure" meta="Tuan · 50 min" value="$55.00" trail={<Button variant="ghost" size="sm" aria-label="Remove Spa pedicure">✕</Button>} />
              <ListRow title="Discount 10%" meta="OK by Mai" value="−$10.00" kind="minus" />
              <ListRow title="Total" value="$90.00" kind="total" />
            </ListCard>} />

          <Pair name="Earnings tickets" where="Tech phone · Earnings" uses="tap = ticket"
            problem="Its own 3-column row (te-row): ticket # where a name would be, tip hidden inside the service text."
            before={<div className="group">
              <div className="te-row te-link"><span className="te-when"><b>#5359</b><span className="cap">2:41 PM</span></span><span className="te-svc">Gel manicure + Art<span className="cap te-tip"> · tip $12.00</span></span><b className="num">$65.00</b><span className="te-go" aria-hidden>›</span></div>
              <div className="te-row te-link"><span className="te-when"><b>#5361</b><span className="cap">4:10 PM</span></span><span className="te-svc">Spa pedicure</span><b className="num">$55.00</b><span className="te-go" aria-hidden>›</span></div>
            </div>}
            after={<ListCard look={look}>
              <ListRow title="Gel manicure + Art" meta="#5359 · 2:41 PM" value="$65.00" valueSub="Tip $12.00" onClick={tap("Ticket #5359")} />
              <ListRow title="Spa pedicure" meta="#5361 · 4:10 PM" value="$55.00" valueSub="No tip" onClick={tap("Ticket #5361")} />
            </ListCard>} />

          <Pair name="Booking" where="Calendar drawer + client booking page" uses="services + total"
            problem="Drawer uses .row + .ad-total, booking page uses .bw-line: same job, two looks, different gaps."
            before={<>
              <div className="group"><div className="row s"><span className="g">Gel manicure<span className="cap">45 min</span></span><span className="num">$45.00</span></div><div className="row ad-total"><b className="grow">Total before tip</b><b className="num">$45.00</b></div></div>
              <div className="bw-items" style={{ marginTop: 12 }}><div className="bw-line"><span className="bw-grow">Gel manicure<span className="cap">45 min</span></span><span className="num">$45.00</span></div><div className="bw-line"><span>Total</span><b className="num">$45.00</b></div></div>
            </>}
            after={<ListCard look={look}>
              <ListRow title="Gel manicure" meta="45 min · Kim" value="$45.00" />
              <ListRow title="Total before tip" value="$45.00" kind="total" />
            </ListCard>} />

          <Pair name="History" where="Gift cards · Clients · Activity" uses="date under the reason"
            problem="Date is a div inside a span, money in bold black, no fixed spot for who did it."
            before={<div className="group">
              <div className="row"><span className="grow">Sold · #5340 · Hanh<div className="cap">Dec 14, 2026, 3:12 PM</div></span><b className="num">$50.00</b></div>
              <div className="row"><span className="grow">Used · #5359<div className="cap">Dec 15, 2026, 2:41 PM</div></span><b className="num">−$20.00</b></div>
            </div>}
            after={<ListCard look={look}>
              <ListRow title="Sold" meta="Dec 14, 3:12 PM · Hanh" value="$50.00" valueSub="#5340" />
              <ListRow title="Used" meta="Dec 15, 2:41 PM" value="−$20.00" valueSub="#5359" kind="minus" />
            </ListCard>} />

          <Pair name="Settings" where="Settings window" uses="88 SettingRows"
            problem="Already good (built Dec 13). Proposal: SettingRow becomes the same ListRow in look C, so Settings and lists share one row."
            before={<div><SettingRow label="Text reminders" desc="24h and 2h before" control={<Switch on={on} onChange={setOn} label="Text reminders" />} /><SettingRow label="Service menu" value="42 services" href="#" /></div>}
            after={<ListCard look={look}>
              <ListRow title="Text reminders" meta="24h and 2h before" trail={<Switch on={on} onChange={setOn} label="Text reminders" />} />
              <ListRow title="Service menu" value={<span className="cap">42 services</span>} href="#" />
            </ListCard>} />

          <Pair name="Open tickets + money" where="Close day · step 1" uses="your 3rd screenshot"
            problem="Hand-made row (cd-open-row) with an inline border, 4 dark buttons on one screen, and the Money panel on the right is a 3rd style (receipt lines)."
            before={<>
              <div className="group" style={{ boxShadow: "none", border: "1px solid var(--line)" }}>
                <div className="row" style={{ minHeight: 58 }}><Avatar name="Grace Johnson" /><span className="grow"><b>Grace Johnson · #5358</b><span className="cap" style={{ display: "block" }}>Regular spa pedicure · Thao</span></span><b className="num" style={{ marginRight: 8 }}>$38.00</b><span style={{ display: "flex", gap: 6 }}><a className="btn primary sm" href="#">Take payment</a><Button size="sm">Leave open</Button></span></div>
                <div className="row" style={{ minHeight: 58 }}><Avatar name="#" /><span className="grow"><b>Walk-in · #5360</b><span className="cap" style={{ display: "block" }}>Gel manicure & gel pedicure · Calvin</span></span><b className="num" style={{ marginRight: 8 }}>$98.00</b><span style={{ display: "flex", gap: 6 }}><a className="btn primary sm" href="#">Take payment</a><Button size="sm">Leave open</Button></span></div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 12 }}><div className="line"><span>Services</span><span>$293.00</span></div><div className="line"><span>Cash (2)</span><span>$293.00</span></div><div className="line" style={{ fontWeight: 700 }}><span>To bank</span><span>$0.00</span></div></div>
            </>}
            after={<>
              <ListCard look={look}>
                <ListRow lead={<Avatar name="Grace Johnson" />} title="Grace Johnson" meta="#5358 · Regular spa pedicure · Thao" value="$38.00" trail={<><Button size="sm" onClick={tap("Charge #5358")}>Charge</Button><Button size="sm" onClick={tap("Leave open #5358")}>Leave open</Button></>} />
                <ListRow lead={<Avatar name="#" />} title="Walk-in" meta="#5360 · Gel manicure & gel pedicure · Calvin" value="$98.00" trail={<><Button size="sm" onClick={tap("Charge #5360")}>Charge</Button><Button size="sm" onClick={tap("Leave open #5360")}>Leave open</Button></>} />
                <ListRow lead={<Avatar name="#" />} title="Walk-in" meta="#5362 · Left open: pays tomorrow" tone="ok" value="$76.00" trail={<Button size="sm" onClick={tap("Undo #5362")}>Undo</Button>} />
              </ListCard>
              <ListCard look={look} title="Money today">
                <ListRow title="Services" value="$293.00" />
                <ListRow title="Cash" meta="2 tickets" value="$293.00" />
                <ListRow title="To bank" value="$0.00" kind="total" />
              </ListCard>
            </>} />

          <section className="kr-anat" data-testid="kr-anatomy">
            <h2 className="kr-name">One row, five spots</h2>
            <ListCard look={look}>
              <ListRow lead={<Avatar name="Kim" />} title="Title · 500" meta="Grey line · 400 · under the title" value="$0.00" valueSub="small grey" trail={<Button size="sm">Action</Button>} />
            </ListCard>
            <ul className="kr-facts cap">
              <li>Lead: photo or icon, 36px. Optional.</li>
              <li>Title + grey line: always stacked together. Status words in the grey line (orange = waiting, green = OK, red = needs you), never colour alone.</li>
              <li>Value: money, time or a tag, right edge, numbers lined up. Optional small grey line under it.</li>
              <li>Trail: ONE small button, a switch, or › when the whole row opens something.</li>
              <li>Kinds: plain · total (bold, line above) · hero (the big number, e.g. your tip) · minus (green money off).</li>
              <li>Heights: 56px with a mouse, 60px on touch screens.</li>
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}
