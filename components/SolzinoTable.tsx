"use client";

import { useEffect, useState } from "react";
import { BlackjackToasts } from "@/components/BlackjackToasts";
import { BlackjackLobby } from "@/components/BlackjackLobby";
import { CoinChip } from "@/components/Coin";
import { CoinflipLobby } from "@/components/CoinflipLobby";
import { RpsHand } from "@/components/RpsHand";
import { RpsLobby } from "@/components/RpsLobby";
import { RewardsPage } from "@/components/RewardsPage";
import { ChatPanel } from "@/components/ChatPanel";
import { LogoMark } from "@/components/LogoMark";
import { FairPanel } from "@/components/FairPanel";
import { JackpotStage } from "@/components/JackpotStage";
import { NoPrivy } from "@/components/NoPrivy";
import { ProfileProvider } from "@/components/ProfileContext";
import { PrivyAccount } from "@/components/PrivyAccount";
import { Sprite } from "@/components/Sprite";
import { SiteFooter } from "@/components/SiteFooter";
import { WinnerRail } from "@/components/WinnerRail";
import { useServerTable } from "@/hooks/useServerTable";
import { setSoundEnabled, tick, unlockAudio } from "@/lib/sound";

type Tab = "jackpot" | "blackjack" | "coinflip" | "rps" | "rewards";
const HAS_PRIVY = Boolean(process.env.NEXT_PUBLIC_PRIVY_APP_ID);

export function SolzinoTable() {
  const table = useServerTable();
  const [sound, setSound] = useState(true);
  const [bjOpen, setBjOpen] = useState<{ id: number | null; key: number }>({ id: null, key: 0 });
  const [cfOpen, setCfOpen] = useState<{ id: number | null; key: number }>({ id: null, key: 0 });
  const [rpsOpen, setRpsOpen] = useState<{ id: number | null; key: number }>({ id: null, key: 0 });
  const [tab, setTab] = useState<Tab>("jackpot");

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      setTab(h === "blackjack" || h === "coinflip" || h === "rps" || h === "rewards" ? h : "jackpot");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = (next: Tab) => {
    setTab(next);
    history.replaceState(null, "", next === "jackpot" ? window.location.pathname : `#${next}`);
  };
  const { seatOpen, setSeatOpen } = table;

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Betting or chatting while signed out asks the account button to start sign-in.
  useEffect(() => {
    if (!seatOpen) return;
    setSeatOpen(false);
    window.dispatchEvent(new Event("solzino:login"));
  }, [seatOpen, setSeatOpen]);

  const soundButton = (
    <button
      type="button"
      className={`ib sb${sound ? "" : " off"}`}
      aria-pressed={sound}
      aria-label="Toggle sound"
      onClick={() => {
        const next = !sound;
        setSound(next);
        setSoundEnabled(next);
        if (next) tick(false);
      }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
        <path fill="#cfc6ee" d="M3 9v6h4l5 4V5L7 9z" />
        <path className="wave" fill="none" stroke="#cfc6ee" strokeWidth="2" strokeLinecap="round" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />
        <path className="slash" stroke="#ff6b6b" strokeWidth="2.5" strokeLinecap="round" d="M4 4l16 16" />
      </svg>
    </button>
  );

  return (
    <ProfileProvider wagerOf={(pid) => table.seats.find((s) => s.id === pid)?.wager ?? null}>
    <div className="app">
      <Sprite />
      <aside className="side">
        <div className="brand">
          <span className="logo" aria-hidden>
            <LogoMark />
          </span>
          <span className="wordmark"><span>SOL</span><span className="zino">ZINO</span></span>
        </div>
        <ChatPanel messages={table.messages} seated={table.seated} onSend={table.sendChat} error={table.chatError} isOwner={table.isOwner} ownerData={table.ownerData} pin={table.chatPin} onMod={table.modChat} />
      </aside>
      <div className="main">
        {table.maintenance && (
          <div className="maint-bar" role="status">Under maintenance. Betting, joining and tips are paused, and nothing will be charged.</div>
        )}
        <header className="top">
          <nav className="navtabs" aria-label="Games">
            <button type="button" className={tab === "jackpot" ? "on" : ""} aria-current={tab === "jackpot" ? "page" : undefined} onClick={() => go("jackpot")}>
              <svg aria-hidden><use href="#cup" /></svg>Jackpot
            </button>
            <button type="button" className={tab === "blackjack" ? "on" : ""} aria-current={tab === "blackjack" ? "page" : undefined} onClick={() => go("blackjack")}>
              <svg viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M7 3h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm4 4c-2 2.500-4 3.500-4 5.500a2 2 0 0 0 3.500 1.300L10 16h2l-.5-2.200A2 2 0 0 0 15 12.500C15 10.500 13 9.500 11 7z" /></svg>Blackjack
            </button>
            <button type="button" className={tab === "coinflip" ? "on" : ""} aria-current={tab === "coinflip" ? "page" : undefined} onClick={() => go("coinflip")}>
              <CoinChip side="heads" size={20} />Coinflip
            </button>
            <button type="button" className={tab === "rps" ? "on" : ""} aria-current={tab === "rps" ? "page" : undefined} onClick={() => go("rps")}>
              <span className="rps-navico" aria-hidden><RpsHand move="rock" up size={20} /></span>RPS
            </button>
            <button type="button" className={`rw-tab${tab === "rewards" ? " on" : ""}`} aria-current={tab === "rewards" ? "page" : undefined} onClick={() => go("rewards")}>
              <svg viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.900V17h3v2H8v-2h3v-2.100A5 5 0 0 1 8.300 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.700zm10 0v2.700A2 2 0 0 0 18 8V7z" /></svg>Rewards
            </button>
          </nav>
          {HAS_PRIVY ? <PrivyAccount>{soundButton}</PrivyAccount> : <NoPrivy>{soundButton}</NoPrivy>}
        </header>
        {tab === "blackjack" ? (
          <div className="content bj-content"><BlackjackLobby key={bjOpen.key} initialOpen={bjOpen.id} /></div>
        ) : tab === "rewards" ? (
          <div className="content bj-content"><RewardsPage /></div>
        ) : tab === "rps" ? (
          <div className="content bj-content"><RpsLobby key={rpsOpen.key} initialOpen={rpsOpen.id} /></div>
        ) : tab === "coinflip" ? (
          <div className="content bj-content"><CoinflipLobby key={cfOpen.key} initialOpen={cfOpen.id} /></div>
        ) : (
        <div className="content">
          <JackpotStage
            round={table.round}
            phase={table.phase}
            remainMs={table.remainMs}
            running={table.running}
            pot={table.pot}
            yourWager={table.yourWager}
            yourChance={table.yourChance}
            seats={table.seats}
            spotlight={table.spotlight}
            spin={table.spin}
            result={table.result}
            banner={table.banner}
            onPlace={table.placeBet}
          />
          <WinnerRail lastWin={table.lastWin} luckiest={table.luckiest} />
          {table.fair && <FairPanel {...table.fair} />}
        </div>
        )}
        <SiteFooter />
        <BlackjackToasts onOpen={(id) => { setBjOpen((cur) => ({ id, key: cur.key + 1 })); go("blackjack"); }} />
        <BlackjackToasts game="rps" onOpen={(id) => { setRpsOpen((cur) => ({ id, key: cur.key + 1 })); go("rps"); }} />
        <BlackjackToasts game="coinflip" onOpen={(id) => { setCfOpen((cur) => ({ id, key: cur.key + 1 })); go("coinflip"); }} />
      </div>
    </div>
    </ProfileProvider>
  );
}
