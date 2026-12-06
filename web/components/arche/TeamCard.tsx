import type { TEAM } from "./content";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { LoadFade } from "./primitives/LoadFade";
import { Reveal } from "./primitives/Reveal";
import { Cross } from "./primitives/Square";

type TeamCardProps = (typeof TEAM.members)[number];

export function TeamCard({ name, role, src, alt }: TeamCardProps) {
  return (
    <Reveal className="tablet:min-w-0 tablet:flex-1">
      <Reveal name="Team Card">
        <div className="flex h-[500px] w-[429px] flex-col bg-arche-accent tablet:h-[300px] tablet:w-full phone:h-[300px] phone:w-full">
          <div
            data-arche="Video/Image Content"
            className="h-[356px] shrink-0 p-[15px] tablet:h-auto tablet:min-h-0 tablet:flex-1 tablet:p-[5px] phone:h-auto phone:min-h-0 phone:flex-1 phone:p-[5px]"
          >
            <LoadFade kind="overshoot" className="relative h-full w-full overflow-hidden">
              <HalftoneImage src={src} alt={alt} width={2944} height={1648} className="object-cover" />
            </LoadFade>
          </div>
          <div
            data-arche="Text Content"
            className="flex shrink-0 flex-col gap-[14px] rounded-[4px] p-[30px] tablet:p-[15px] phone:p-[15px]"
          >
            <h3 className="arche-card-title text-arche-bg">{name}</h3>
            <div data-arche="Content" className="flex items-center gap-[4px]">
              <Cross tone="white" />
              <p className="arche-card-body text-arche-bg">{role}</p>
            </div>
          </div>
        </div>
      </Reveal>
    </Reveal>
  );
}
