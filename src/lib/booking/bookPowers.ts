// One booking panel + calendar for every role (Dec 14, Oliver: "build like components, so the experience for nail tech
// and owner or front desk are similar … call out and confirm which are available on each role"). This is the ONE
// place that says which parts each role gets. Screens hide what a role can't use (never greyed out). The database
// still checks every save (appt_save for the desk, staff_book / staff_appt_change / staff_appt_cancel / tech_set_end
// for a tech), so this only shapes the screen.
import type { Role } from "@/lib/auth";
import { can, type RolePerms } from "@/lib/roles";

export type BookPowers = {
  /** Calendar shows every tech (desk) or only my own column (tech). */
  allTechs: boolean;
  /** Tap / drag empty time = New booking. */
  book: boolean;
  /** Step 4 Tech: pick any tech or Anyone. Off = always me. */
  pickTech: boolean;
  /** Step 1 Client: any salon client by phone (desk) or only my clients + a new one (tech). */
  clients: "salon" | "mine";
  /** Full client phone (owner only); everyone else ••last 4. */
  fullPhone: boolean;
  /** Custom service (not on the menu) on the booking. */
  custom: boolean;
  /** Booked from: Online · Phone · Walk-in. */
  source: boolean;
  /** Repeat a booking every n weeks (desk only). */
  repeat: boolean;
  /** Note on the booking (everyone). */
  note: boolean;
  /** Drag to move / stretch: any booking, only my own, or none. */
  move: "any" | "own" | "none";
  /** Cancel: any booking, only my own, or none. */
  cancel: "any" | "own" | "none";
  /** Paid / started bookings can still be fixed (desk) or are locked (tech). */
  editLocked: boolean;
};

export function bookPowers(role: Role, perms: RolePerms | null | undefined, membershipId?: string): BookPowers {
  if (role !== "tech") {
    return { allTechs: true, book: true, pickTech: true, clients: "salon", fullPhone: role === "owner", custom: true, source: true, repeat: true, note: true,
      move: "any", cancel: "any", editLocked: true };
  }
  return {
    allTechs: false,
    book: can(perms, role, "tech.book", membershipId),
    pickTech: false,
    clients: "mine",
    fullPhone: false,
    custom: true, // this booking only; saving to the menu stays desk + owner OK (Oliver, Dec 14)
    source: false, // booked from the tech's phone (saved as staff_phone); talk with Elang later
    repeat: false,
    note: true,
    move: can(perms, role, "tech.edit", membershipId) ? "own" : "none",
    cancel: can(perms, role, "tech.cancel", membershipId) ? "own" : "none",
    editLocked: false,
  };
}

/** The rows of the table Oliver confirms (same words as the thread), for the Design System sample + Settings → Roles. */
export const POWER_ROWS: (keyof BookPowers)[] = ["allTechs", "book", "pickTech", "clients", "fullPhone", "custom", "source", "repeat", "note", "move", "cancel", "editLocked"];
