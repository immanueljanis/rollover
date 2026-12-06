import { ASSETS, PROCESS } from "./content";
import { PhaseCard } from "./PhaseCard";
import { Eyebrow } from "./primitives/Eyebrow";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { TextReveal } from "./primitives/TextReveal";

export function Process() {
  return (
    <section
      id="process"
      data-arche="Process Section"
      className="relative z-[1] flex h-[1222px] w-full scroll-mt-[100px] flex-col items-center gap-[32px] px-[30px] py-[100px] tablet:h-[979px] phone:h-auto phone:justify-center phone:pt-0 phone:pb-[50px]"
    >
      <div data-arche="Background Image" className="absolute inset-x-0 top-px -bottom-px flex flex-col">
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <HalftoneImage src={ASSETS.processFrame} width={1648} height={2944} className="object-cover object-top" />
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <HalftoneImage src={ASSETS.processFrame} width={1648} height={2944} className="object-cover object-bottom" />
        </div>
      </div>
      <div
        data-arche="Text"
        className="relative flex w-[1335px] shrink-0 flex-col items-center gap-[24px] pt-[48px] pb-[20px] text-center tablet:w-min phone:w-full phone:gap-[16px]"
      >
        <Eyebrow text={PROCESS.eyebrow} />
        <div data-arche="Heading" className="flex w-full flex-col items-center gap-[10px]">
          <TextReveal as="h2" text={PROCESS.title} preset="heading" className="arche-h2 text-black" />
          <TextReveal
            text={PROCESS.body}
            preset="body"
            phoneFade={{ delay: 0.6 }}
            className="arche-body w-[560px] shrink-0 text-center tablet:w-[483px] phone:w-[348px]"
          />
        </div>
      </div>
      <div
        data-arche="Content"
        className="arche-shadow-process relative flex w-min shrink-0 flex-col items-center gap-[100px] p-[30px] tablet:w-[559px] tablet:gap-[24px] phone:w-[330px] phone:gap-[50px]"
      >
        {PROCESS.phases.map((phase) => (
          <PhaseCard key={phase.title} {...phase} />
        ))}
      </div>
    </section>
  );
}
