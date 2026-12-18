// Terms, privacy and text-message terms in plain words. One place, shown at /legal/<doc>.
// DRAFT (Nov 18): have a lawyer read these before the first paying salon. CONTACT must be a real inbox.
export const LEGAL_UPDATED = "December 18, 2026";
// Name registered with US carriers for our texts (A2P 10DLC sole proprietor brand, Nov 19). Carriers check the
// privacy + terms pages name it. Switch to the EO Collective brand once that is registered.
export const TEXT_BRAND = "Viet Nguyen, doing business as PolishOS";
export const CONTACT = "support@polishosapp.com";
export const COMPANY = "EO Collective";

export type LegalDoc = { title: string; intro: string; parts: { h: string; p: string[] }[] };

export const LEGAL: Record<"terms" | "privacy" | "texts", LegalDoc> = {
  terms: {
    title: "Terms of Service",
    intro: `PolishOS is made by ${COMPANY}. These terms are the deal between us and a salon that uses PolishOS. By using PolishOS you agree to them.`,
    parts: [
      { h: "What PolishOS does", p: [
        "PolishOS helps a nail salon run its day: checkout, booking, staff pay sheets, client history and reports.",
        "We give you the tool. You run your salon, set your prices and pay your staff. The numbers PolishOS shows help you decide; they are not legal, tax or payroll advice.",
      ] },
      { h: "Your account", p: [
        "Salons join by invite. The owner decides who is on the team and what each person can do.",
        "Keep sign-in codes, passwords and PINs private. Tell us right away if you think someone else got in.",
      ] },
      { h: "Your data stays yours", p: [
        "The salon owns its data: clients, tickets, bookings, staff and pay records. You can ask for a copy at any time.",
        "We do not sell your data and we do not read private client or staff details. We see salon health only (for example: is the reader online, did the day close).",
        "We open a salon's account to help only when the owner turns on support access. It ends by itself after 24 hours and every step is logged.",
      ] },
      { h: "Price and payment", p: [
        "One flat price per salon, shown before you start. All staff are included. No extra fee per tech, per new client or per payout.",
        "The plan includes service texts to your clients (confirmations, reminders, receipts), including your salon's text number and its carrier sign-up.",
        "Promo texts use prepaid text credit. The cost is shown before every send.",
        "You can cancel any time. Your plan runs to the end of the period you paid for.",
      ] },
      { h: "Card payments", p: [
        "Card payments run on Stripe, in the salon's own Stripe account. Money goes from the client to the salon. Stripe's fees and Stripe's own terms apply.",
        "PolishOS never holds your money and adds nothing on top of the card fee.",
        "When the owner connects payments, the salon signs up with Stripe directly and accepts Stripe's own agreement. The salon is the seller on every card payment.",
        "The salon handles its own refunds, chargebacks (disputes) and dispute fees. Stripe may check, hold or pause a salon's account under its own rules; PolishOS cannot change that.",
        "Card readers are bought from Stripe and covered by Stripe's warranty.",
      ] },
      { h: "Texts to your clients", p: [
        "Texts to a salon's clients (confirmations, reminders, receipts, promos) are sent for the salon, from the salon's own number, under the salon's own registration with phone carriers.",
        "The salon is responsible for getting each client's permission before texting them, keeping proof of it, and following texting laws. PolishOS records each yes and STOP and never texts a client who said STOP.",
        "Carriers decide whether to approve a salon's texting. Approval can take weeks, and carriers may block or delay texts. PolishOS cannot promise approval or delivery.",
      ] },
      { h: "Other companies we use", p: [
        "PolishOS relies on other companies, such as Stripe (payments), Twilio (texts), our hosting and our database. Their own terms apply to their part, and we are not responsible when one of them has an outage or changes its rules or prices.",
        "If a price from one of them that you pay changes, we tell you before it applies to you.",
      ] },
      { h: "Tips and pay", p: [
        "Tips belong to the staff who earned them. PolishOS shows tips and any card fee on every ticket.",
        "The salon is responsible for following wage, tip and tax law in its state.",
      ] },
      { h: "Fair use", p: [
        "Do not use PolishOS to break the law, to send texts people did not agree to, or to get into another salon's data.",
        "We may pause an account that does this, after telling the owner why.",
      ] },
      { h: "When things go wrong", p: [
        "PolishOS works with weak or no internet and syncs later, and we back up data every day. Still, no software is perfect and we cannot promise it never stops.",
        "As far as the law allows, what we owe you for a problem is limited to what you paid us in the 3 months before it.",
      ] },
      { h: "Leaving", p: [
        "If you stop using PolishOS, ask us and we send your data. After that we delete it, except what the law makes us keep.",
      ] },
      { h: "SMS Terms", p: [
        `PolishOS text messages are sent by ${TEXT_BRAND}.`,
        "Staff: when a salon owner adds you to their team with your permission, we text you a one-time invite link to join and set your PIN, and account notices (salon ready, sign-in help). Clients who said yes get booking confirmations, reminders and receipts from their salon.",
        "Message frequency varies. Message and data rates may apply.",
        "Reply STOP to stop texts at any time; we confirm by text and send no more. Reply START to get them again. Reply HELP for help, or write to " + CONTACT + ".",
        "Carriers are not liable for delayed or undelivered messages.",
        "We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes. See the Privacy Policy.",
      ] },
      { h: "Changes", p: [
        "If we change these terms we tell the owner by email or text before the change starts.",
        `Questions: ${CONTACT}.`,
      ] },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    intro: `This page says what PolishOS (made by ${COMPANY}) keeps, why, and who can see it. Text messages are sent by ${TEXT_BRAND}.`,
    parts: [
      { h: "Who is in charge of the data", p: [
        "Each salon owns its data and decides how it is used. PolishOS keeps it safe for the salon.",
        "If you are a client and want to see, fix or remove your details, ask your salon. They can do it, and we help them if needed.",
      ] },
      { h: "What we keep", p: [
        "Salon owners and staff: name, phone, email, role, a PIN (stored scrambled, we cannot read it), clock-in times, earnings and tips.",
        "Clients: name, phone, email if given, birthday if given, visits, services, notes and nail photos the salon adds, gift card and points balance, and whether you said yes to texts.",
        "Payments: amount, tip, time, card type and last 4 digits. Full card numbers never reach PolishOS; Stripe handles them.",
        "Devices: the type of device and browser, to keep sign-in safe and fix problems.",
      ] },
      { h: "Why we keep it", p: [
        "To run checkout, booking, pay sheets and reports for the salon.",
        "To send texts and emails you agreed to: codes, confirmations, reminders, receipts.",
        "To keep accounts safe and find problems.",
      ] },
      { h: "Who can see it", p: [
        "Only people in your salon, and each role sees only its part. For example, a tech sees their own bookings and only the last 4 digits of a client's phone.",
        "Our team sees salon health, not private details, unless the owner turns on support access for 24 hours.",
        "Companies that help us run the service, only as needed: Supabase (database), Vercel (hosting), Stripe (payments), Twilio (texts and login codes), an email sender, and Anthropic (reads a menu when a salon asks to import one).",
        "We never sell personal data and never share it for ads.",
        "We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes.",
      ] },
      { h: "How long", p: [
        "As long as the salon uses PolishOS. When a salon leaves, we give back its data and delete it, except records the law makes us keep.",
      ] },
      { h: "Keeping it safe", p: [
        "Data is walled off per salon, sent over a secure connection and backed up daily. Staff actions use a PIN and are logged.",
      ] },
      { h: "Your choices", p: [
        "Texts: reply STOP to any text to stop them. Reply HELP for help.",
        "You can ask to see, fix or delete your details. Ask your salon, or write to us and we pass it on.",
        `Questions: ${CONTACT}.`,
      ] },
    ],
  },
  texts: {
    title: "Text messages",
    intro: `Salons that use PolishOS can send text messages to their clients and staff. Texts are sent by ${TEXT_BRAND}. This page says what to expect.`,
    parts: [
      { h: "What you get", p: [
        "If you said yes to texts when booking or at the salon: booking confirmations, reminders (about 1 day and 2 hours before), receipts, and now and then an offer from your salon.",
        "Salon staff: when your salon owner adds your mobile number to the team (with your OK), you get one invite text with a link to join and set your PIN, plus account notices.",
        "Sign-in codes are sent only when you ask to sign in.",
      ] },
      { h: "Saying yes is your choice", p: [
        "Texts are off until you say yes. You do not have to say yes to book or to buy anything.",
      ] },
      { h: "How many and what it costs", p: [
        "How many depends on your visits; usually a few per booking. We do not charge for texts. Your phone company's message and data rates may apply.",
      ] },
      { h: "Stop or get help", p: [
        "Reply STOP to any text to stop all texts from that salon. Reply HELP for help.",
        `You can also ask the salon, or write to ${CONTACT}.`,
      ] },
      { h: "Your number", p: [
        "Your phone number is used only by your salon, for the texts above. It is never sold or shared for ads. We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes. See the Privacy Policy.",
      ] },
    ],
  },
};
