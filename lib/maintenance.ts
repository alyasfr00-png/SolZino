/**
 * Stakes and tips are sent on-chain from the player's wallet before the server sees them. If the game is in
 * maintenance the server would refuse the bet after the SOL has already left, so ask first and stop the payment.
 * If the check itself cannot be reached, let the payment go ahead; the server still enforces maintenance.
 */
export async function assertOpen() {
  let on = false;
  try {
    const res = await fetch("/api/maintenance", { cache: "no-store" });
    on = Boolean(((await res.json()) as { maintenance?: boolean }).maintenance);
  } catch {
    return;
  }
  if (on) throw new Error("The game is under maintenance. Nothing was charged.");
}
