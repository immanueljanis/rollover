import { MANIFESTO } from "./content";
import { LoadFade } from "./primitives/LoadFade";
import { Reveal } from "./primitives/Reveal";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

export function ManifestoCard() {
  return (
    <Reveal name="Manifesto Card" className="shrink-0">
      <LoadFade
        kind="spring"
        className="arche-hover arche-shadow-manifesto relative flex h-[432px] w-[429px] flex-col justify-between bg-arche-accent p-[15px] tablet:h-[370px] tablet:w-[332px] phone:h-[370px] phone:w-[332px]"
      >
        <span className="absolute top-1/2 left-1/2 z-[6] h-[403px] w-[399px] -translate-x-1/2 -translate-y-1/2 opacity-80 tablet:h-[337px] tablet:w-[302px] phone:h-[337px] phone:w-[302px]">
          <Square tone="white" />
        </span>
        <div data-arche="Quote" className="relative flex h-[88px] justify-center pt-[30px] tablet:h-[73px] tablet:pt-[15px] phone:h-[73px] phone:pt-[15px]">
          <TextReveal as="h3" text={MANIFESTO.quote} preset="cardTitle" className="arche-quote" />
        </div>
        <div data-arche="Text" className="relative px-[30px] tablet:px-[15px] phone:px-[15px]">
          <TextReveal as="h3" text={MANIFESTO.body} preset="quoteBody" className="arche-quote-body" />
        </div>
        <div data-arche="Text" className="relative px-[30px] pb-[30px] tablet:px-[15px] tablet:pb-[15px] phone:px-[15px] phone:pb-[15px]">
          <TextReveal as="h4" text={MANIFESTO.signature} preset="cardTitle" className="arche-bullet" />
        </div>
      </LoadFade>
    </Reveal>
  );
}
