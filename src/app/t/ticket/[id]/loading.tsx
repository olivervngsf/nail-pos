// Shown at once while the ticket page comes from the server (Dec 15, Oliver: "it didn't change and it was slow"):
// with this the tap moves straight to the ticket, so the slide-in plays on this waiting shape instead of the
// screen freezing until the server answers. Empty aria-busy = the kit's soft shimmer (globals.css).
export default function Loading() {
  return <main className="phone tk-phone" aria-busy="true" />;
}
