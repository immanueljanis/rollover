import type { LOOP } from "./content";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { LoadFade } from "./primitives/LoadFade";
import { Reveal } from "./primitives/Reveal";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

type ServicesCardProps = (typeof LOOP.cards)[number];

export function ServicesCard({ title, body, src, alt, revealDelay }: ServicesCardProps) {
  return (
    <Reveal delay={revealDelay} className="shrink-0">
      <div
        data-arche="Services Card"
        className="flex h-[604px] w-[429px] flex-col tablet:h-[400px] tablet:w-[300px] phone:h-[400px] phone:w-[300px]"
      >
        <div
          data-arche="Video/Image Content"
          className="arche-hover relative h-[420px] shrink-0 p-[15px] tablet:h-auto tablet:min-h-0 tablet:flex-1 tablet:p-[5px] phone:h-auto phone:min-h-0 phone:flex-1 phone:p-[5px]"
        >
          <LoadFade kind="overshoot" className="relative h-full w-full overflow-hidden">
            <HalftoneImage src={src} alt={alt} width={1672} height={941} className="object-cover" />
          </LoadFade>
          <Square />
        </div>
        <div
          data-arche="Text Content"
          className="flex shrink-0 flex-col gap-[14px] rounded-[4px] p-[30px] tablet:gap-[8px] tablet:p-[15px] phone:gap-[8px] phone:p-[15px]"
        >
          <TextReveal as="h3" text={title} preset="cardTitle" className="arche-card-title text-black" />
          <TextReveal text={body} preset="cardBody" className="arche-card-body" />
        </div>
      </div>
    </Reveal>
  );
}
