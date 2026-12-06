"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useState } from "react";
import { ASSETS, NAV_LINKS, PRIMARY_SHORT } from "./content";
import { Button } from "./primitives/Button";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { LoadFade } from "./primitives/LoadFade";
import { Logo } from "./primitives/Logo";
import { MenuLink } from "./primitives/MenuLink";
import { Square } from "./primitives/Square";
import { EASE_FRAMER, SPRING_UI } from "./primitives/tokens";

const BAR_OFFSET_PX = 5;
const PANEL_FADE = { duration: 0.4, ease: EASE_FRAMER, delay: 0.2 } as const;
const INSTANT = { duration: 0 } as const;

export function Navbar({ anchorBase = "" }: { anchorBase?: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const reduced = useReducedMotion();
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const barTransition = reduced ? INSTANT : SPRING_UI;
  const links = NAV_LINKS.map((link) => (link.href.startsWith("#") ? { ...link, href: `${anchorBase}${link.href}` } : link));

  return (
    <nav
      data-arche="Desktop"
      className="arche-rails relative z-10 h-[100px] w-full shrink-0 pt-[30px] pr-[30px] pb-[10px] pl-[30px] tablet:h-[75px] tablet:pt-[15px] tablet:pr-[10px] tablet:pb-[15px] tablet:pl-[15px] phone:h-[75px] phone:p-[15px]"
    >
      <LoadFade
        name="Container"
        delay={0.2}
        className="sticky top-[5px] z-10 flex h-[60px] w-[800px] items-center justify-between pr-[8px] pl-[15px] tablet:h-[45px] tablet:w-[785px] tablet:pr-[4px] tablet:pl-[8px] phone:h-[45px] phone:w-[360px] phone:pr-[4px] phone:pl-[8px]"
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <HalftoneImage src={ASSETS.navStrip} width={1089} height={214} priority className="object-cover object-center" />
          <div className="absolute inset-0 bg-[rgb(245_245_245/0.8)]" />
        </div>
        <Square />
        <Logo className="relative h-[45px]" href={`${anchorBase}#hero`} />
        <div className="relative flex shrink-0 items-center gap-[26px] pl-[20px] tablet:hidden phone:hidden">
          {links.map((link) => (
            <MenuLink key={link.label} {...link} />
          ))}
        </div>
        <div className="relative flex shrink-0 items-center gap-[10px] pl-[20px] tablet:gap-[4px] tablet:pl-0 phone:gap-[4px] phone:pl-0">
          <Button variant="primaryNav" {...PRIMARY_SHORT} />
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
            className="relative hidden h-[40px] w-[40px] cursor-pointer flex-col items-center justify-center gap-[8px] tablet:flex phone:flex"
          >
            <motion.span
              className="block h-[2px] w-[24px] bg-black"
              animate={{ y: open ? BAR_OFFSET_PX : 0, rotate: open ? 45 : 0 }}
              transition={barTransition}
            />
            <motion.span
              className="block h-[2px] w-[24px] bg-black"
              animate={{ y: open ? -BAR_OFFSET_PX : 0, rotate: open ? -45 : 0 }}
              transition={barTransition}
            />
          </button>
        </div>
        <AnimatePresence>
          {open && (
            <>
              <div aria-hidden className="fixed inset-0 z-[-1]" onClick={close} />
              <motion.div
                id={panelId}
                initial={{ opacity: 0.001 }}
                animate={{ opacity: 1, transition: reduced ? INSTANT : PANEL_FADE }}
                exit={{ opacity: 0, transition: reduced ? INSTANT : { duration: 0.2, ease: EASE_FRAMER } }}
                className="absolute top-[396%] left-0 flex -translate-y-1/2 flex-col gap-[12px] bg-arche-bg p-[20px] phone:top-[376%]"
              >
                <Square />
                {links.map((link) => (
                  <div key={link.label} className="relative">
                    <MenuLink {...link} onClick={close} />
                  </div>
                ))}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </LoadFade>
    </nav>
  );
}
