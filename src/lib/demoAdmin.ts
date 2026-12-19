// "Open demo as…" (Oliver, Dec 19): a platform admin opens Lotus Demo Nails as one demo person in one tap,
// from Admin → System → Demo logins. No numbers or codes to type.
// Steps: open this device for demos (12h pass) → sign the admin out → sign in as the demo number with its fixed test code.
import { sendCode, verifyCode } from "@/lib/auth";
import { unlockDemo } from "@/lib/demoGate";
import { signOut } from "@/lib/auth";

/** Supabase test phone code for the demo numbers (Auth → Phone → Test phone numbers). Useless without the device pass. */
export const DEMO_CODE = "123456";

/** Who you can open the demo as (supabase/seed/test_salon.sql, same rows on live as Lotus Demo Nails). */
export const DEMO_PEOPLE = [
  { phone: "5550100001", name: "Lan", role: "Owner" },
  { phone: "5550100002", name: "Mai", role: "Manager" },
  { phone: "5550100003", name: "Hanh", role: "Front desk" },
  { phone: "5550100005", name: "Kim", role: "Tech" },
] as const;

/** null = signed in as the demo person; else a plain error. The admin is signed out either way once the pass is made. */
export async function openDemoAs(phone: string): Promise<string | null> {
  try {
    await unlockDemo();
  } catch (e) {
    return (e as Error).message;
  }
  await signOut();
  return (await sendCode(phone)) ?? (await verifyCode(phone, DEMO_CODE));
}
