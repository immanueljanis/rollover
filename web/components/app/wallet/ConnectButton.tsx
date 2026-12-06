"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useConnect, useConnectors, useDisconnect, useSwitchChain, type Connector } from "wagmi";
import { EXPLORER } from "@/lib/chain";
import { shortAddress } from "@/lib/format";
import { useEnsNames } from "@/lib/hooks";
import { ActionButton } from "./ActionButton";
import { SEPOLIA_ID } from "./config";
import { walletErrorMessage } from "./errors";
import { useWallet } from "./useWallet";

const MENU_ITEM = "arche-eyebrow arche-dim flex w-full cursor-pointer items-center whitespace-nowrap px-[14px] py-[8px] text-left text-black";

function pickConnectors(connectors: readonly Connector[]): readonly Connector[] {
  const announced = connectors.filter((connector) => connector.id !== "injected");
  return announced.length > 0 ? announced : connectors;
}

export function ConnectButton({ className = "" }: { className?: string }) {
  const wallet = useWallet();
  const connectors = pickConnectors(useConnectors());
  const connect = useConnect();
  const switchChain = useSwitchChain();
  const disconnect = useDisconnect();
  const address = wallet.kind === "ready" || wallet.kind === "wrong-network" ? wallet.address : undefined;
  const names = useEnsNames(address ? [address] : []);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && event.target instanceof Node && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const connectWith = (connector: Connector) => {
    setOpen(false);
    connect.mutate({ connector, chainId: SEPOLIA_ID });
  };

  const label = address ? (names[address] ?? shortAddress(address)) : "";
  const error = connect.error ?? switchChain.error;

  return (
    <div ref={rootRef} className={`relative flex flex-col items-end ${className}`}>
      {wallet.kind === "ready" ? (
        <ActionButton
          tone="secondary"
          label={label}
          hoverLabel="Wallet menu"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((value) => !value)}
        />
      ) : wallet.kind === "wrong-network" ? (
        <ActionButton
          tone="accent"
          label={switchChain.isPending ? "Check wallet…" : "Switch to Sepolia"}
          hoverLabel={switchChain.isPending ? "Check wallet…" : `${shortAddress(wallet.address)} → Sepolia`}
          disabled={switchChain.isPending}
          onClick={() => switchChain.mutate({ chainId: SEPOLIA_ID })}
        />
      ) : (
        <ActionButton
          label={wallet.kind === "connecting" || connect.isPending ? "Connecting…" : "Connect wallet"}
          hoverLabel={wallet.kind === "connecting" || connect.isPending ? "Check wallet…" : "Sepolia only"}
          disabled={wallet.kind === "connecting" || connect.isPending}
          aria-expanded={connectors.length > 1 ? open : undefined}
          aria-controls={connectors.length > 1 ? menuId : undefined}
          onClick={() => (connectors.length === 1 ? connectWith(connectors[0]) : setOpen((value) => !value))}
        />
      )}

      {open && (
        <div id={menuId} className="absolute top-[calc(100%+8px)] right-0 z-30 min-w-[220px] bg-arche-bg py-[6px] arche-shadow-process">
          <span aria-hidden className="arche-sq" />
          {wallet.kind === "ready" && address ? (
            <>
              <p className="arche-mono px-[14px] pt-[4px] pb-[8px] text-[12px] leading-[16px] text-black/60">{shortAddress(address)} · Sepolia</p>
              <button type="button" className={MENU_ITEM} onClick={() => void navigator.clipboard.writeText(address).then(() => setOpen(false))}>
                Copy address
              </button>
              <a className={MENU_ITEM} href={`${EXPLORER}/address/${address}`} target="_blank" rel="noreferrer">
                View on Etherscan ↗
              </a>
              <button
                type="button"
                className={`${MENU_ITEM} text-arche-accent!`}
                onClick={() => {
                  setOpen(false);
                  disconnect.mutate();
                }}
              >
                Disconnect
              </button>
            </>
          ) : connectors.length === 0 ? (
            <a className={MENU_ITEM} href="https://metamask.io/download" target="_blank" rel="noreferrer">
              No wallet found · Get MetaMask ↗
            </a>
          ) : (
            connectors.map((connector) => (
              <button key={connector.uid} type="button" className={`${MENU_ITEM} gap-[10px]`} onClick={() => connectWith(connector)}>
                {connector.icon && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={connector.icon} alt="" width={18} height={18} className="size-[18px]" />
                )}
                {connector.name}
              </button>
            ))
          )}
        </div>
      )}

      {error && !open && (
        <p role="status" className="arche-mono absolute top-[calc(100%+6px)] right-0 z-20 max-w-[280px] text-right text-[12px] leading-[16px] text-arche-accent">
          {error.name === "ProviderNotFoundError" ? "No browser wallet found. Install MetaMask, Rabby or Brave Wallet." : walletErrorMessage(error)}
        </p>
      )}
    </div>
  );
}
