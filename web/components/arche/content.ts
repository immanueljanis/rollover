export const LINKS = {
  dashboard: "/dashboard",
  tryBuyer: "/try",
  agent: "/agent",
  ens: "/ens",
  github: "https://github.com/immanueljanis/rollover",
  gateway: "https://server-production-087d77c1.up.railway.app/health",
  vaultEtherscan: "https://sepolia.etherscan.io/address/0x3a0Ed69808b40025fD50888E4d131F31F1558f5e",
  capEtherscan: "https://sepolia.etherscan.io/address/0x56A18B26665De96d2b98E57190bFBF76a028130d",
} as const;

export const NAV_LINKS = [
  { label: "Protocol", href: "#architecture" },
  { label: "Process", href: "#process" },
  { label: "Agent", href: LINKS.agent },
  { label: "ENS", href: LINKS.ens },
  { label: "GitHub", href: LINKS.github },
] as const;

export const PRIMARY = { label: "Open live vault", hoverLabel: "Watch it run", href: LINKS.dashboard } as const;
export const PRIMARY_SHORT = { label: "Live vault", hoverLabel: "Open vault", href: LINKS.dashboard } as const;
export const BUYER = { label: "Try as buyer", hoverLabel: "Pay per call", href: LINKS.tryBuyer } as const;
export const BUYER_SHORT = { label: "Try buying", hoverLabel: "Pay a call", href: LINKS.tryBuyer } as const;

export const HERO = {
  eyebrow: "YOUR AI CREDIT DOESN’T ROLL OVER.",
  title: "Now it does, as yield.",
  body: "Rollover puts perishable AI capacity in a vault. An agent reserves what the owner will use, sells the rest per request, and compounds the revenue into rCAP.",
  imageAlt: "A halftone angel sculpture over a vault of rolling AI capacity.",
} as const;

export const CLIENTS = {
  eyebrow: "BUILT ON THE OPEN ETHEREUM STACK",
  title: "From one ENS name to a compounding swap on Uniswap v4.",
  body: "Buyers pay in Circle USDC with EIP-3009 signatures, the vault settles on Sepolia, and every revenue swap is public.",
  logos: [
    { name: "Ethereum" },
    { name: "Sepolia" },
    { name: "Uniswap v4" },
    { name: "ENS" },
    { name: "Circle USDC" },
    { name: "EIP-3009" },
  ],
} as const;

export const MANIFESTO = {
  eyebrow: "THE RESET PROBLEM",
  title: "Every day, AI credit paid for in full expires unused at reset.",
  quote: "\"",
  body: "Daily credits and request quotas reset whether you used them or not. Rollover sells the slack before it expires and hands the yield back to the owner.",
  signature: "— ROLLOVER.",
} as const;

export const OPERATIONAL = {
  eyebrow: "OWNER PROTECTIONS",
  title: "An agent that cannot overreach.",
  body: "The vault checks every agent action against the owner's policy and reverts what breaks it, mined in public on Etherscan.",
  bullets: [
    "— OverReserve reverts.",
    "— BelowFloor reverts.",
    "— Owner miss stays at zero.",
  ],
} as const;

export const LOOP = {
  eyebrow: "EVERY EPOCH, 60 SECONDS",
  title: "The rollover loop",
  body: "Each epoch, capacity is split, sold, and compounded before the reset hits.",
  cards: [
    {
      title: "Reserve",
      body: "The planning agent forecasts the owner's use at P90 and locks that share before anything is sold.",
      src: "/ref-assets/5AfgoreYcZ3FeuirOmYM6tK4A.png",
      alt: "Halftone laurel wreath forming an open circular frame, the owner's reserved share.",
      revealDelay: 0.4,
    },
    {
      title: "Sell",
      body: "Buyer agents pay per request in USDC. The price decays toward the floor as the reset approaches.",
      src: "/ref-assets/FMBnew3JYdSNa05DhSP49gG51Yg.png",
      alt: "Halftone sculptural head framed by a monumental portal, the open sales window.",
      revealDelay: 0,
    },
    {
      title: "Compound",
      body: "Revenue lands in the vault, swaps to CAP on Uniswap v4, and lifts the value of every rCAP.",
      src: "/ref-assets/JADFdcxbz48BnZzsgn2XAqvvYoE.png",
      alt: "Halftone classical wing extending into open space, yield compounding upward.",
      revealDelay: 0.4,
    },
  ],
} as const;

export const PROCESS = {
  eyebrow: "FROM DEPOSIT TO COMPOUND",
  title: "Six Steps",
  body: "Deposit, plan, enforce, sell, price, compound. Then the next epoch begins.",
  phases: [
    { title: "Phase I", body: "Deposit CAP, receive rCAP. The agent plans each epoch's reserve from owner demand." },
    { title: "Phase II", body: "The vault enforces the policy while buyer agents pay per request in signed USDC." },
    { title: "Phase III", body: "The price falls toward reset, revenue compounds into CAP, and the rCAP rate rises." },
  ],
} as const;

export const TEAM = {
  eyebrow: "WHO RUNS THE VAULT",
  title: "The roles behind every epoch.",
  body: "Rollover runs on named roles, not people: an owner who deposits CAP, agents that plan and buy, and a vault that holds the rules.",
  members: [
    {
      name: "The Agent",
      role: "agent.rollover.eth",
      src: "/ref-assets/yQf4bsdDIbC7M7WR70YSu65y0os.png",
      alt: "Portrait representing the planning agent, agent.rollover.eth.",
    },
    {
      name: "The Buyers",
      role: "buyer0/1.rollover.eth",
      src: "/ref-assets/pOKsB3QuZXFjT51gGkpeY6f6II.png",
      alt: "Portrait representing the buyer agents, buyer0 and buyer1.rollover.eth.",
    },
    {
      name: "The Vault",
      role: "vault.rollover.eth",
      src: "/ref-assets/cmjlrrueqiipWw7B3nGrsSe6I64.png",
      alt: "Portrait representing the vault, vault.rollover.eth.",
    },
  ],
} as const;

export const FAQ = {
  eyebrow: "FREQUENTLY ASKED QUESTIONS",
  title: "Fair Questions",
  body: "What judges and builders ask first about owners, buyers, the agent, and where the yield comes from.",
  items: [
    {
      question: "What does Rollover actually do?",
      answer:
        "Owners deposit perishable AI capacity as CAP. Each epoch an agent sells the slack and compounds the revenue, so one rCAP is worth more CAP over time.",
    },
    {
      question: "Can the agent sell what the owner needs?",
      answer:
        "No. The vault reverts OverReserve if the agent sells into the owner's reserve and BelowFloor if it prices under the floor. Both reverts are mined in public.",
    },
    {
      question: "How do buyer agents pay?",
      answer:
        "Per request in USDC. An HTTP 402 returns a quote, the buyer signs an EIP-3009 authorization, and the money settles into the vault, not the agent's wallet.",
    },
    {
      question: "Why does the price fall during an epoch?",
      answer:
        "A unit that expires in a minute is worth more sold cheap than never sold, so the quote decays toward the owner's floor as the reset approaches.",
    },
    {
      question: "How does a buyer find the vault?",
      answer:
        "Through ENS. vault.rollover.eth resolves the vault address and stores the gateway URL and vault parameters as text records. No address is hard-coded.",
    },
  ],
} as const;

export const CTA = {
  eyebrow: "LIVE ON ETHEREUM SEPOLIA",
  title: "Put idle credit to work.",
  body: "Watch the live vault: utilization up against the baseline, owner miss at zero, and the rCAP rate climbing.",
} as const;

export const FOOTER = {
  rights: "© 2026 Rollover. Built on Ethereum Sepolia.",
  columns: [
    [
      { label: "Dashboard", href: LINKS.dashboard },
      { label: "Agent", href: LINKS.agent },
      { label: "ENS", href: LINKS.ens },
      { label: "Try it", href: LINKS.tryBuyer },
    ],
    [
      { label: "Vault (rCAP)", href: LINKS.vaultEtherscan },
      { label: "CAP token", href: LINKS.capEtherscan },
    ],
    [
      { label: "GitHub", href: LINKS.github },
      { label: "Gateway", href: LINKS.gateway },
    ],
  ],
} as const;

export const ASSETS = {
  navStrip: "/ref-assets/n4STjhWHOOxqhRFoDbwTho74OCM.png",
  heroDesktop: "/ref-assets/0w0qwEFKa288EqQq2SBotntUpbE.png",
  heroTablet: "/ref-assets/2kfLIBd1mfhRBldMqHLvDwR0tY.png",
  heroPhone: "/ref-assets/gxCnqw18lajATdEzbHQtI9Ud4c.png",
  clients: "/ref-assets/9ASpNibqqpwmGO6LIMll9Ti7fk.png",
  manifestoLeft: "/ref-assets/P1GhJhxUrWiZsU9jGn1L1ovees0.png",
  manifestoRight: "/ref-assets/zDuqYBwiwIZtairk3UsgSYAUydU.png",
  operational: "/ref-assets/FcaoF9uIayDlJXIXgnjb7h8GY.png",
  processFrame: "/ref-assets/jlmiucTNtCRDOX8ajUfLn3hFc3Y.png",
  teamDesktop: "/ref-assets/WxV8luyVh7VJvt9uqisq1SPpWU.png",
  teamPhone: "/ref-assets/DrNqF5Gz6NaTi0KD3YNY6GqSLg.png",
  cta: "/ref-assets/Gin5w9Fy7PmtsSiAcRhgvL7X3T4.png",
} as const;
