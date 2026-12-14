"use client";

import { usePrivy } from "@privy-io/react-auth";
import { useSignAndSendTransaction, useWallets } from "@privy-io/react-auth/solana";
import {
  LAMPORTS_PER_SOL, PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction,
} from "@solana/web3.js";
import { Buffer } from "buffer";
import { getBase58Decoder } from "@solana/kit";
import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Mark } from "@/components/Mark";
import { ProfileContext } from "@/components/ProfileContext";
import { WalletModal } from "@/components/WalletModal";
import { api, setTokenGetter } from "@/lib/api-client";
import { setPayBet, type PayTarget } from "@/lib/pay-bet";
import { setPayTip } from "@/lib/pay-tip";
import { assertOpen } from "@/lib/maintenance";
import { TransactionList } from "@/components/TransactionList";
import { TipInbox } from "@/components/TipInbox";
import { savePfp, shrinkPfp } from "@/lib/pfp";
import { isHoldingBalance, subscribeBalanceHold, useHeldSol } from "@/lib/balanceHold";
import { armedTipCover, getSession, resetSession, setSession, useSession } from "@/lib/session";
import { CHAIN, NETWORK, connection } from "@/lib/solana";

const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

function useSolUsd() {
  const [usd, setUsd] = useState<number | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () => {
      fetch("/api/sol-price")
        .then((r) => r.json())
        .then((body: { usd?: number }) => {
          if (!stop && typeof body.usd === "number" && body.usd > 0) setUsd(body.usd);
        })
        .catch(() => {});
    };
    load();
    const id = window.setInterval(load, 60_000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, []);
  return usd;
}

function Balance({ sol, network, onOpen }: { sol: number | null; network: string; onOpen: () => void }) {
  const usd = useSolUsd();
  const shown = useHeldSol(sol);
  const [display, setDisplay] = useState<number | null>(shown);
  const [dir, setDir] = useState<"up" | "down" | null>(null);
  const fromRef = useRef<number | null>(null);

  useEffect(() => {
    if (shown == null) return;
    const from = fromRef.current;
    fromRef.current = shown;
    if (from == null || Math.abs(from - shown) < 1e-9) {
      setDisplay(shown);
      return;
    }
    setDir(shown > from ? "up" : "down");
    const start = performance.now();
    let raf = 0;
    const run = (now: number) => {
      const t = Math.min(1, (now - start) / 720);
      const e = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (shown - from) * e);
      if (t < 1) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    const clear = window.setTimeout(() => setDir(null), 980);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(clear);
    };
  }, [shown]);

  const dollars = display != null && usd != null ? display * usd : null;
  const usdLabel = dollars == null
    ? "Fetching live SOL price…"
    : dollars.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: Math.abs(dollars) > 0 && Math.abs(dollars) < 0.01 ? 4 : 2,
        maximumFractionDigits: Math.abs(dollars) > 0 && Math.abs(dollars) < 0.01 ? 4 : 2,
      });

  return (
    <div className={`bal${dir ? ` ${dir}` : ""}`} title={`Your Privy Solana wallet (${network})`} tabIndex={0}>
      <span className="bal-ico"><svg className="sol" aria-hidden><use href="#sol" /></svg></span>
      <span className="bal-txt">
        <b>{display == null ? "…" : display.toFixed(3)}<em>SOL</em></b>
      </span>
      <button type="button" className="bal-dep" onClick={onOpen}>Deposit</button>
      <span className="bal-tip">{usdLabel}</span>
    </div>
  );
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function PrivyAccount({ children }: { children: ReactNode }) {
  const { ready, authenticated, login, logout, user, getAccessToken } = usePrivy();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();
  const session = useSession();
  const profile = useContext(ProfileContext);
  const wallet = authenticated ? wallets[0] : undefined;
  const address = wallet?.address;

  const [walletSol, setWalletSol] = useState<number | null>(null);
  const [pfp, setPfp] = useState<string | null>(null);
  const [showName, setShowName] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showTx, setShowTx] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [nameOk, setNameOk] = useState<string | null>(null);
  const [open, setOpen] = useState<"add" | "cash" | "receive" | null>(null);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const pid = getSession().pid;
    setPfp(pid ? localStorage.getItem(`solzino-pfp-${pid}`) : null);
  }, [authenticated, session.pid]);

  useEffect(() => {
    if (authenticated && session.pid) {
      api<{ me: { needsUsername?: boolean; name?: string; pid?: string; pfp?: string | null } }>("/api/state")
        .then((s) => {
          if (s.me?.needsUsername) setShowName(true);
          if (s.me?.name) setNameInput(s.me.name);
          if (s.me?.pfp) {
            setPfp(s.me.pfp);
            if (s.me.pid) localStorage.setItem(`solzino-pfp-${s.me.pid}`, s.me.pfp);
          } else if (s.me?.pid) {
            const local = localStorage.getItem(`solzino-pfp-${s.me.pid}`);
            if (local) {
              const pid = s.me.pid;
              void shrinkPfp(local)
                .then(async (small) => {
                  localStorage.setItem(`solzino-pfp-${pid}`, small);
                  await api("/api/pfp", { method: "POST", body: { pfp: small } });
                  setPfp(small);
                  window.dispatchEvent(new Event("solzino:pfp"));
                })
                .catch(() => {});
            }
          }
        })
        .catch(() => {});
    }
  }, [authenticated, session.pid]);

  useEffect(() => {
    setTokenGetter(authenticated ? () => getAccessToken() : null);
    return () => setTokenGetter(null);
  }, [authenticated, getAccessToken]);

  useEffect(() => {
    if (ready && !authenticated) resetSession();
  }, [ready, authenticated]);

  useEffect(() => {
    setSession({ walletSol });
  }, [walletSol]);

  const refreshWallet = useCallback(async () => {
    if (!address) return;
    try {
      const bal = await connection.getBalance(new PublicKey(address));
      setWalletSol(bal / LAMPORTS_PER_SOL);
    } catch (e) {
      console.warn("balance fetch failed", e);
      setWalletSol((v) => v ?? 0);
    }
  }, [address]);

  useEffect(() => {
    let was = isHoldingBalance();
    let later = 0;
    const unsub = subscribeBalanceHold(() => {
      const now = isHoldingBalance();
      if (was && !now) {
        void refreshWallet();
        window.clearTimeout(later);
        later = window.setTimeout(() => void refreshWallet(), 2500);
      }
      was = now;
    });
    return () => {
      unsub();
      window.clearTimeout(later);
    };
  }, [refreshWallet]);

  useEffect(() => {
    if (!address) return;
    const first = window.setTimeout(() => void refreshWallet(), 0);
    const id = window.setInterval(() => void refreshWallet(), 10_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [address, refreshWallet]);

  useEffect(() => {
    const onLogin = () => {
      if (ready && !authenticated) login();
    };
    window.addEventListener("solzino:login", onLogin);
    return () => window.removeEventListener("solzino:login", onLogin);
  }, [ready, authenticated, login]);

  // Register the Privy Solana wallet as the payout destination for pot wins (90% of pot).
  useEffect(() => {
    if (!authenticated || !address) return;
    let cancelled = false;
    void (async () => {
      try {
        await api("/api/wallet", { method: "POST", body: { address } });
      } catch {
        if (!cancelled) console.warn("[solzino] could not register Privy wallet for payouts");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authenticated, address]);

  // Privy wallet IS the player balance: bets send SOL from it; wins pay back to it.
  const payBetFromWallet = useCallback(
    async (sol: number, target?: PayTarget): Promise<unknown> => {
      await assertOpen();
      const s = getSession();
      const betLamports = Math.round(sol * LAMPORTS_PER_SOL);
      // An armed tip voucher covers part of the stake, for the jackpot and for blackjack.
      const { cover, noticeId } = armedTipCover(betLamports);
      const walletLamports = betLamports - cover;
      if (walletLamports <= 0) {
        return target
          ? api(target.path, { method: "POST", body: { ...target.body, sol, noticeId } })
          : api("/api/bet", { method: "POST", body: { sol, noticeId } });
      }
      if (!wallet || !s.house || !s.depositCode) {
        throw new Error("Wallet is still loading. Try again in a moment.");
      }
      const lamports = walletLamports;
      const from = new PublicKey(wallet.address);
      const { blockhash } = await connection.getLatestBlockhash();
      const message = new TransactionMessage({
        payerKey: from,
        recentBlockhash: blockhash,
        instructions: [
          SystemProgram.transfer({
            fromPubkey: from,
            toPubkey: new PublicKey(s.house),
            lamports,
          }),
          new TransactionInstruction({
            programId: MEMO_PROGRAM,
            keys: [],
            data: Buffer.from(s.depositCode, "utf8"),
          }),
        ],
      }).compileToV0Message();
      const result = await signAndSendTransaction({
        transaction: new VersionedTransaction(message).serialize(),
        wallet,
        chain: CHAIN,
        options: { optimisticBroadcast: true },
      });
      const raw = (result as { signature: unknown }).signature;
      const sig = typeof raw === "string" ? raw : getBase58Decoder().decode(raw as Uint8Array);

      // Confirm over plain HTTP instead of a WebSocket.
      let confirmed = false;
      for (let i = 0; i < 30 && !confirmed; i++) {
        const { value } = await connection.getSignatureStatuses([sig]);
        const st = value[0];
        if (st?.err) throw new Error("The payment transaction failed.");
        if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) confirmed = true;
        else await sleep(1000);
      }
      if (!confirmed) throw new Error("Payment sent but not confirmed yet. Please try again shortly.");
      const out = target
        ? await api(target.path, { method: "POST", body: { ...target.body, sol, sig, noticeId } })
        : await api("/api/bet", { method: "POST", body: { sol, sig, noticeId } });
      void refreshWallet();
      return out;
    },
    [wallet, signAndSendTransaction, refreshWallet],
  );

  useEffect(() => {
    if (authenticated && address) setPayBet(payBetFromWallet);
    else setPayBet(null);
    return () => setPayBet(null);
  }, [authenticated, address, payBetFromWallet]);

  const payTipFromWallet = useCallback(
    async (pid: string, sol: number) => {
      await assertOpen();
      const s = getSession();
      if (!wallet || !s.house) throw new Error("Wallet is still loading. Try again in a moment.");
      const lamports = Math.round(sol * LAMPORTS_PER_SOL);
      if (lamports <= 0) throw new Error("Enter a tip greater than 0.");
      const from = new PublicKey(wallet.address);
      const { blockhash } = await connection.getLatestBlockhash();
      const message = new TransactionMessage({
        payerKey: from,
        recentBlockhash: blockhash,
        instructions: [
          SystemProgram.transfer({
            fromPubkey: from,
            toPubkey: new PublicKey(s.house),
            lamports,
          }),
          new TransactionInstruction({
            programId: MEMO_PROGRAM,
            keys: [],
            data: Buffer.from(`tip:${pid}`, "utf8"),
          }),
        ],
      }).compileToV0Message();
      const result = await signAndSendTransaction({
        transaction: new VersionedTransaction(message).serialize(),
        wallet,
        chain: CHAIN,
        options: { optimisticBroadcast: true },
      });
      const raw = (result as { signature: unknown }).signature;
      const sig = typeof raw === "string" ? raw : getBase58Decoder().decode(raw as Uint8Array);
      let confirmed = false;
      for (let i = 0; i < 30 && !confirmed; i++) {
        const { value } = await connection.getSignatureStatuses([sig]);
        const st = value[0];
        if (st?.err) throw new Error("The tip transaction failed.");
        if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) confirmed = true;
        else await sleep(1000);
      }
      if (!confirmed) throw new Error("Tip sent but not confirmed yet. Please try again shortly.");
      await api("/api/tip", { method: "POST", body: { pid, sol, sig } });
      void refreshWallet();
    },
    [wallet, signAndSendTransaction, refreshWallet],
  );

  useEffect(() => {
    if (authenticated && address) setPayTip(payTipFromWallet);
    else setPayTip(null);
    return () => setPayTip(null);
  }, [authenticated, address, payTipFromWallet]);

  const withdrawFromPrivy = useCallback(async (to: string, sol: number) => {
    if (!wallet || !address) throw new Error("Your Privy wallet is still loading.");
    const from = new PublicKey(address);
    const dest = new PublicKey(to);
    const { blockhash } = await connection.getLatestBlockhash();
    const message = new TransactionMessage({
      payerKey: from,
      recentBlockhash: blockhash,
      instructions: [
        SystemProgram.transfer({ fromPubkey: from, toPubkey: dest, lamports: Math.round(sol * LAMPORTS_PER_SOL) }),
      ],
    }).compileToV0Message();
    await signAndSendTransaction({
      transaction: new VersionedTransaction(message).serialize(),
      wallet,
      chain: CHAIN,
      options: { optimisticBroadcast: true },
    });
    window.setTimeout(() => void refreshWallet(), 2500);
  }, [wallet, address, signAndSendTransaction, refreshWallet]);

  const airdrop = useCallback(async () => {
    if (!address) return;
    await connection.requestAirdrop(new PublicKey(address), LAMPORTS_PER_SOL);
    window.setTimeout(() => void refreshWallet(), 4000);
  }, [address, refreshWallet]);

  const signedIn = authenticated && address;

  return (
    <>
      {signedIn ? (
        <>
          <Balance sol={walletSol} network={NETWORK} onOpen={() => setOpen("receive")} />
        </>
      ) : (
        <button type="button" className="signin" disabled={!ready} onClick={() => login()}>Sign in</button>
      )}
      {children}
      {signedIn && <TipInbox />}
      {signedIn && (
        <div className="me">
          <button type="button" className="avatar" onClick={() => setMenu((m) => !m)} aria-label="Account menu" aria-expanded={menu}>
            {pfp ? <img src={pfp} alt="" style={{ width: 46, height: 46, borderRadius: 14, objectFit: "cover" }} /> : <Mark name="You" hue={265} size={46} />}
          </button>
          <i />
          {menu && (
            <div className="dd panel">
              <p>{user?.email?.address ?? "Signed in"}</p>
              <button type="button" onClick={() => { setMenu(false); setOpen("receive"); }}>Wallet</button>
              <button type="button" onClick={() => {
                setMenu(false);
                const s = getSession();
                if (s.pid) profile.open({ pid: s.pid, name: nameInput || "You", hue: 265 });
              }}>Profile</button>
              <button type="button" onClick={() => { setMenu(false); setShowTx(true); }}>Transactions</button>
              <button type="button" onClick={() => { setMenu(false); setShowSettings(true); }}>Settings</button>
              <button type="button" onClick={() => { setMenu(false); setWalletSol(null); void logout(); }}>Sign out</button>
            </div>
          )}
        </div>
      )}
      {showName && (
        <div className="rc-back">
          <article className="name-modal panel" role="dialog" aria-modal="true">
            <h3>Pick a username</h3>
            <p className="small">This is how others see you in chat and the pot.</p>
            <input value={nameInput} onChange={(e) => setNameInput(e.target.value)} placeholder="username" maxLength={20} />
            {nameErr && <p className="err">{nameErr}</p>}
            <button type="button" className="go" onClick={async () => {
              setNameErr(null);
              try {
                const r = await api<{ name: string }>("/api/username", { method: "POST", body: { name: nameInput } });
                setNameInput(r.name);
                setShowName(false);
              } catch (e) {
                setNameErr(e instanceof Error ? e.message : "Could not save.");
              }
            }}>Save</button>
          </article>
        </div>
      )}
      {showTx && (
        <div className="rc-back" onMouseDown={(e) => e.target === e.currentTarget && setShowTx(false)}>
          <article className="name-modal panel" role="dialog" aria-modal="true">
            <button type="button" className="pf-x" onClick={() => setShowTx(false)} aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" /></svg></button>
            <h3>Transactions</h3>
            <TransactionList />
          </article>
        </div>
      )}
      {showSettings && (
        <div className="rc-back" onMouseDown={(e) => e.target === e.currentTarget && setShowSettings(false)}>
          <article className="name-modal panel" role="dialog" aria-modal="true">
            <button type="button" className="pf-x" onClick={() => setShowSettings(false)} aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" /></svg></button>
            <h3>Settings</h3>
            <div className="set-pfp">
              {pfp ? <img src={pfp} alt="" className="pf-pfp" /> : <Mark name={nameInput || "You"} hue={265} size={72} />}
              <div>
                <p className="small">Profile photo</p>
                <label className="pf-upload">
                  Change photo
                  <input type="file" accept="image/*" hidden onChange={(e) => {
                    const file = e.target.files?.[0];
                    const pid = getSession().pid;
                    if (!file || !pid) return;
                    void savePfp(pid, file).then((url) => {
                      setPfp(url);
                      setNameOk("Profile photo updated.");
                      setNameErr(null);
                    }).catch((err) => {
                      setNameErr(err instanceof Error ? err.message : "Could not save that photo.");
                      setNameOk(null);
                    });
                  }} />
                </label>
              </div>
            </div>
            <label className="small">Username</label>
            <input value={nameInput} onChange={(e) => { setNameInput(e.target.value); setNameOk(null); }} maxLength={20} />
            {nameErr && <p className="err">{nameErr}</p>}
            {nameOk && <p className="msgb ok" role="status">{nameOk}</p>}
            <button type="button" className="btn" onClick={async () => {
              setNameErr(null);
              setNameOk(null);
              try {
                const r = await api<{ name: string }>("/api/username", { method: "POST", body: { name: nameInput } });
                setNameInput(r.name);
                setNameOk("Username updated.");
              } catch (e) {
                setNameErr(e instanceof Error ? e.message : "Could not save.");
              }
            }}>Save username</button>
          </article>
        </div>
      )}
      {open && address && (
        <WalletModal
          address={address}
          walletSol={walletSol}
          network={session.network || NETWORK}
          initialTab={open}
          onClose={() => setOpen(null)}
          onWithdraw={withdrawFromPrivy}
          onAirdrop={airdrop}
        />
      )}
    </>
  );
}