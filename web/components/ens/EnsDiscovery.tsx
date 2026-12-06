"use client";

import type { ReactNode } from "react";
import { BUYER, PRIMARY } from "../arche/content";
import { Button } from "../arche/primitives/Button";
import { Eyebrow } from "../arche/primitives/Eyebrow";
import { Reveal } from "../arche/primitives/Reveal";
import { Cross, Square } from "../arche/primitives/Square";
import { TextReveal } from "../arche/primitives/TextReveal";
import { EXPLORER } from "./client";
import { RECORD_KEYS, ROLE_NAMES, VAULT_NAME, useEnsDiscovery, type Lookup, type RecordKey, type RoleName } from "./useEnsDiscovery";

type Tone = "dark" | "light";

const COPY = {
  eyebrow: "ENS DISCOVERY · ETHEREUM SEPOLIA",
  title: "One name is all a buyer needs.",
  body: "Everything on this page is resolved live in your browser from vault.rollover.eth on Sepolia. No contract address is hard-coded: the name gives the vault, the gateway, and the agents.",
  recordsEyebrow: "TEXT RECORDS",
  recordsTitle: "What the name carries.",
  recordsBody: "Five text records on vault.rollover.eth tell a buyer where to send requests and which rules the vault runs.",
  gatewayEyebrow: "GATEWAY · FROM THE url RECORD",
  rolesEyebrow: "PRIMARY NAMES",
  rolesTitle: "Names, both ways.",
  rolesBody: "Each agent's name resolves to its address, and that address reverse-resolves to the same name. The dashboard labels every buyer this way.",
  codeEyebrow: "FOR BUYER AGENTS",
  codeTitle: "Three calls, no config.",
} as const;

const RECORD_NOTES: Record<RecordKey, string> = {
  url: "Gateway base URL. Quotes, payments and model calls go here.",
  "rollover.lstoken": "Liquid share token (rCAP). It is the vault itself.",
  "rollover.source": "Where the perishable capacity comes from.",
  "rollover.epoch": "Epoch length in seconds. Capacity resets every epoch.",
  "rollover.floor": "Floor price per unit in USDC base units (5000 = $0.005).",
};

const ROLE_LABELS: Record<RoleName, string> = {
  "agent.rollover.eth": "Planning agent",
  "buyer0.rollover.eth": "Buyer agent 0",
  "buyer1.rollover.eth": "Buyer agent 1",
};

const SNIPPET = `const name = "vault.rollover.eth"
const vault = await client.getEnsAddress({ name })
const gateway = await client.getEnsText({ name, key: "url" })
const quote = await fetch(\`\${gateway}/quote\`).then((r) => r.json())`;

const ERROR_TEXT = "text-[#c2001b]";

function sameAddress(a: string | null | undefined, b: string | null | undefined) {
  return Boolean(a && b && a.toLowerCase() === b.toLowerCase());
}

function Skeleton({ tone = "dark", width = "w-[240px]" }: { tone?: Tone; width?: string }) {
  return (
    <span className="inline-flex max-w-full items-center">
      <span
        aria-hidden
        className={`inline-block h-[14px] max-w-full motion-safe:animate-pulse ${width} ${tone === "light" ? "bg-white/25" : "bg-black/10"}`}
      />
      <span className="sr-only">Resolving</span>
    </span>
  );
}

function Value<T>({ lookup, tone = "dark", width, children }: { lookup: Lookup<T>; tone?: Tone; width?: string; children: (value: T) => ReactNode }) {
  if (lookup.status === "loading") return <Skeleton tone={tone} width={width} />;
  if (lookup.status === "error") {
    return <span className={`arche-card-body ${tone === "light" ? "text-white" : ERROR_TEXT}`}>Could not resolve: {lookup.message}</span>;
  }
  return <>{children(lookup.value)}</>;
}

function AddressLink({ address, tone = "dark" }: { address: string; tone?: Tone }) {
  return (
    <a
      href={`${EXPLORER}/address/${address}`}
      target="_blank"
      rel="noreferrer"
      className={`arche-dim arche-mono break-all underline decoration-dashed underline-offset-4 ${tone === "light" ? "text-white" : "text-black"}`}
    >
      {address}
    </a>
  );
}

function Badge({ match, tone = "dark", children }: { match: boolean; tone?: Tone; children: ReactNode }) {
  const color = match ? (tone === "light" ? "text-white" : "text-black") : ERROR_TEXT;
  return (
    <span className={`arche-eyebrow inline-flex items-center gap-[6px] whitespace-nowrap uppercase ${color}`}>
      <Cross tone={tone === "light" ? "white" : "accent"} />
      {children}
    </span>
  );
}

function Missing() {
  return <span className={`arche-card-body ${ERROR_TEXT}`}>No record set</span>;
}

function SectionHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="flex flex-col gap-[24px] pt-[48px] pb-[30px] tablet:pt-[30px] phone:gap-[16px] phone:pt-[30px]">
      <Eyebrow text={eyebrow} />
      <div className="flex flex-col gap-[10px]">
        <TextReveal as="h2" text={title} preset="heading" className="arche-h2 text-black" />
        {body && <TextReveal text={body} preset="body" phoneFade={{ delay: 0.6 }} className="arche-body w-[680px] tablet:w-[653px] phone:w-full" />}
      </div>
    </div>
  );
}

export function EnsDiscovery() {
  const { vault, records, roles, health, refresh } = useEnsDiscovery();
  const vaultAddress = vault.status === "ok" ? vault.value : null;
  const agentAddress = roles["agent.rollover.eth"].status === "ok" ? roles["agent.rollover.eth"].value.forward : null;
  const busy = vault.status === "loading" || health.status === "loading";

  return (
    <>
      <section id="hero" className="relative flex w-full scroll-mt-[100px] flex-col items-center px-[30px] pt-[100px] pb-[100px] phone:px-[15px] phone:pt-[60px] phone:pb-[60px]">
        <div className="flex w-[1335px] flex-col gap-[16px] tablet:w-full phone:w-full">
          <Eyebrow text={COPY.eyebrow} />
          <TextReveal as="h1" text={COPY.title} preset="heroTitle" phoneFade={{ delay: 0.4 }} className="arche-h1 w-[860px] text-black tablet:w-[600px] phone:w-full" />
          <TextReveal text={COPY.body} preset="eyebrow" phoneFade={{ delay: 0.6 }} className="arche-body w-[720px] tablet:w-[600px] phone:w-full" />
          <Reveal delay={0.4} className="mt-[50px] w-full phone:mt-[30px]">
            <div className="arche-hover relative flex items-end justify-between gap-[30px] p-[30px] tablet:flex-col tablet:items-start phone:flex-col phone:items-start phone:gap-[20px] phone:p-[15px]">
              <Square />
              <div className="flex min-w-0 flex-col gap-[14px]">
                <p className="arche-eyebrow text-black/60">NAME</p>
                <p className="arche-card-title break-words text-black">{VAULT_NAME}</p>
              </div>
              <div className="flex min-w-0 flex-col items-end gap-[14px] text-right tablet:items-start tablet:text-left phone:items-start phone:text-left">
                <div className="flex items-center gap-[16px]">
                  <p className="arche-eyebrow text-black/60">VAULT ADDRESS · RESOLVED LIVE</p>
                  <button
                    type="button"
                    onClick={refresh}
                    disabled={busy}
                    className="arche-dim arche-eyebrow cursor-pointer text-black underline decoration-dashed underline-offset-4 disabled:cursor-default disabled:opacity-40"
                  >
                    {busy ? "Resolving…" : "Resolve again"}
                  </button>
                </div>
                <p className="arche-body text-black" aria-live="polite">
                  <Value lookup={vault} width="w-[360px]">
                    {(address) => (address ? <AddressLink address={address} /> : <Missing />)}
                  </Value>
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="arche-border-t relative flex w-full flex-col items-center px-[30px] pb-[100px] phone:px-[15px] phone:pb-[60px]">
        <div className="flex w-[1335px] flex-col tablet:w-full phone:w-full">
          <SectionHeading eyebrow={COPY.recordsEyebrow} title={COPY.recordsTitle} body={COPY.recordsBody} />
          <Reveal className="w-full">
            <dl className="arche-border-y relative flex flex-col">
              {RECORD_KEYS.map((key, i) => (
                <div
                  key={key}
                  className={`relative grid grid-cols-[240px_minmax(0,1fr)_360px] items-baseline gap-[24px] px-[15px] py-[22px] tablet:grid-cols-[200px_minmax(0,1fr)] phone:grid-cols-1 phone:gap-[8px] phone:px-0 ${i > 0 ? "arche-border-t" : ""}`}
                >
                  <dt className="arche-eyebrow flex items-center gap-[8px] text-black">
                    <Cross />
                    {key}
                  </dt>
                  <dd className="arche-mono min-w-0 text-[16px] leading-[24px] break-words text-black phone:text-[14px] phone:leading-[22px]">
                    <Value lookup={records[key]}>
                      {(value) => {
                        if (!value) return <Missing />;
                        if (key === "rollover.lstoken") {
                          return (
                            <span className="flex flex-wrap items-center gap-x-[16px] gap-y-[6px]">
                              <AddressLink address={value} />
                              {vaultAddress && <Badge match={sameAddress(value, vaultAddress)}>{sameAddress(value, vaultAddress) ? "Matches vault" : "Differs from vault"}</Badge>}
                            </span>
                          );
                        }
                        if (key === "url") {
                          return (
                            <a href={value} target="_blank" rel="noreferrer" className="arche-dim break-all underline decoration-dashed underline-offset-4">
                              {value}
                            </a>
                          );
                        }
                        return value;
                      }}
                    </Value>
                  </dd>
                  <dd className="arche-card-body tablet:col-start-2 phone:col-start-1">{RECORD_NOTES[key]}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      <section className="relative flex w-full flex-col items-center px-[30px] pb-[100px] phone:px-[15px] phone:pb-[60px]">
        <Reveal className="w-[1335px] tablet:w-full phone:w-full">
          <div className="relative flex flex-col gap-[30px] bg-arche-accent p-[30px] text-white after:pointer-events-none after:absolute after:inset-0 after:border-[5px] after:border-solid after:border-white after:content-[''] phone:gap-[20px] phone:p-[20px]">
            <span className="pointer-events-none absolute inset-[15px] opacity-80">
              <Square tone="white" />
            </span>
            <div className="relative flex flex-col gap-[14px] p-[15px] phone:p-[5px]">
              <div className="flex items-center gap-[8px]">
                <Cross tone="white" />
                <p className="arche-eyebrow text-white">{COPY.gatewayEyebrow}</p>
              </div>
              <p className="arche-quote-body break-all not-italic">
                <Value lookup={health} tone="light" width="w-[420px]">
                  {(value) => (value ? `GET ${value.url}` : "The vault has no url record, so there is no gateway to call.")}
                </Value>
              </p>
            </div>
            <div className="relative grid grid-cols-5 gap-[1px] p-[15px] tablet:grid-cols-3 phone:grid-cols-2 phone:p-[5px]">
              <HealthCell label="HTTP">
                <Value lookup={health} tone="light" width="w-[80px]">
                  {(value) => (value ? `${value.httpStatus} · ${value.ms} ms` : "—")}
                </Value>
              </HealthCell>
              <HealthCell label="OK">
                <Value lookup={health} tone="light" width="w-[60px]">
                  {(value) => (value?.ok === true ? "true" : value?.ok === false ? "false" : "—")}
                </Value>
              </HealthCell>
              <HealthCell label="EPOCH">
                <Value lookup={health} tone="light" width="w-[60px]">
                  {(value) => (value?.epoch ?? "—")}
                </Value>
              </HealthCell>
              <HealthCell label="QUEUED">
                <Value lookup={health} tone="light" width="w-[40px]">
                  {(value) => (value?.queued ?? "—")}
                </Value>
              </HealthCell>
              <HealthCell label="SERVES">
                <Value lookup={health} tone="light" width="w-[120px]">
                  {(value) =>
                    value?.vault && vaultAddress ? (
                      <Badge tone="light" match={sameAddress(value.vault, vaultAddress)}>
                        {sameAddress(value.vault, vaultAddress) ? "The ENS vault" : "Another vault"}
                      </Badge>
                    ) : (
                      "—"
                    )
                  }
                </Value>
              </HealthCell>
            </div>
            <div className="relative flex flex-wrap gap-x-[40px] gap-y-[10px] px-[15px] pb-[15px] phone:px-[5px] phone:pb-[5px]">
              <Value lookup={health} tone="light" width="w-[300px]">
                {(value) =>
                  value?.agent ? (
                    <p className="arche-card-body flex flex-wrap items-center gap-x-[12px] gap-y-[4px] text-white">
                      <span className="text-white/70">Agent signing settlements</span>
                      <AddressLink address={value.agent} tone="light" />
                      {agentAddress && (
                        <Badge tone="light" match={sameAddress(value.agent, agentAddress)}>
                          {sameAddress(value.agent, agentAddress) ? "agent.rollover.eth" : "Not agent.rollover.eth"}
                        </Badge>
                      )}
                    </p>
                  ) : null
                }
              </Value>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="arche-border-t relative flex w-full flex-col items-center px-[30px] pb-[100px] phone:px-[15px] phone:pb-[60px]">
        <div className="flex w-[1335px] flex-col tablet:w-full phone:w-full">
          <SectionHeading eyebrow={COPY.rolesEyebrow} title={COPY.rolesTitle} body={COPY.rolesBody} />
          <div className="flex gap-[24px] tablet:flex-col phone:flex-col">
            {ROLE_NAMES.map((role, i) => (
              <Reveal key={role} delay={i * 0.15} className="min-w-0 flex-1">
                <RoleCard role={role} lookup={roles[role]} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="arche-border-t relative flex w-full flex-col items-center px-[30px] pb-[100px] phone:px-[15px] phone:pb-[60px]">
        <div className="flex w-[1335px] flex-col tablet:w-full phone:w-full">
          <SectionHeading eyebrow={COPY.codeEyebrow} title={COPY.codeTitle} />
          <Reveal className="w-full">
            <div className="relative overflow-x-auto p-[30px] phone:p-[15px]">
              <Square />
              <pre className="arche-mono text-[15px] leading-[26px] text-black phone:text-[12px] phone:leading-[20px]">
                <code>{SNIPPET}</code>
              </pre>
            </div>
          </Reveal>
          <div className="flex items-center gap-[24px] pt-[40px] phone:gap-[16px]">
            <Button variant="primaryLarge" {...PRIMARY} />
            <Button variant="secondary" {...BUYER} />
          </div>
        </div>
      </section>
    </>
  );
}

function HealthCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-[8px] border border-dashed border-white/40 p-[15px]">
      <p className="arche-eyebrow text-white/70">{label}</p>
      <div className="arche-mono text-[18px] leading-[26px] text-white phone:text-[15px]">{children}</div>
    </div>
  );
}

function RoleCard({ role, lookup }: { role: RoleName; lookup: Lookup<{ forward: string | null; reverse: string | null }> }) {
  return (
    <div className="arche-hover relative flex h-full flex-col gap-[24px] p-[30px] phone:p-[15px]">
      <Square />
      <div className="flex flex-col gap-[10px]">
        <p className="arche-eyebrow text-black/60">{ROLE_LABELS[role].toUpperCase()}</p>
        <p className="arche-card-title text-[40px] leading-[40px] break-words text-black phone:text-[28px] phone:leading-[30px]">{role}</p>
      </div>
      <dl className="flex flex-col gap-[14px]">
        <div className="flex flex-col gap-[4px]">
          <dt className="arche-card-body">Forward · name → address</dt>
          <dd className="arche-card-body text-black">
            <Value lookup={lookup} width="w-[200px]">
              {(value) => (value.forward ? <AddressLink address={value.forward} /> : <Missing />)}
            </Value>
          </dd>
        </div>
        <div className="flex flex-col gap-[4px]">
          <dt className="arche-card-body">Reverse · address → name</dt>
          <dd className="arche-card-body text-black">
            <Value lookup={lookup} width="w-[160px]">
              {(value) => (value.reverse ? <span className="arche-mono">{value.reverse}</span> : value.forward ? <Missing /> : "—")}
            </Value>
          </dd>
        </div>
      </dl>
      <div className="mt-auto">
        <Value lookup={lookup} width="w-[140px]">
          {(value) => (
            <Badge match={value.reverse === role}>{value.reverse === role ? "Forward and reverse match" : "Names do not match"}</Badge>
          )}
        </Value>
      </div>
    </div>
  );
}
