import { ASSETS, OPERATIONAL } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { TextReveal } from "./primitives/TextReveal";

export function Operational() {
  return (
    <section
      id="operational"
      data-arche="Operational Section"
      className="relative flex w-full scroll-mt-[100px] flex-col pt-[200px] pb-[100px] tablet:pt-[100px] phone:pt-[100px]"
    >
      <div
        data-arche="Content"
        className="arche-border-t arche-ops-border relative isolate flex h-[100vh] flex-col items-center justify-between px-[30px] pb-[100px] tablet:h-[70vh] phone:h-[88.507vh] phone:justify-start phone:gap-[50px] phone:px-[15px] phone:pb-0"
      >
        <div
          data-arche="Background Image"
          className="absolute inset-0 overflow-hidden bg-arche-accent tablet:right-[-1px]"
        >
          <HalftoneImage
            src={ASSETS.operational}
            width={2944}
            height={1394}
            className="relative z-[1] object-cover object-right phone:rotate-180"
          />
        </div>
        <div
          data-arche="Text"
          className="relative flex w-[1335px] shrink-0 flex-col gap-[24px] pt-[48px] pb-[20px] tablet:w-full tablet:pt-[28px] phone:w-full phone:gap-[16px] phone:pt-[13px]"
        >
          <Eyebrow text={OPERATIONAL.eyebrow} tone="white" />
          <div data-arche="Heading" className="flex flex-col gap-[10px]">
            <TextReveal
              as="h2"
              text={OPERATIONAL.title}
              preset="heading"
              className="arche-h2 w-fit text-white tablet:max-w-[389px] phone:max-w-[240px]"
            />
            <TextReveal
              text={OPERATIONAL.body}
              preset="body"
              phoneFade={{ delay: 0.6 }}
              className="arche-body w-[760px] text-white/80 tablet:w-[389px] phone:w-[349px]"
            />
          </div>
        </div>
        <div className="relative flex w-[1335px] shrink-0 flex-col gap-[29px] tablet:w-full phone:w-full">
          {OPERATIONAL.bullets.map((bullet) => (
            <div key={bullet} data-arche="Text" className="rounded-[4px]">
              <TextReveal as="h4" text={bullet} preset="cardTitle" className="arche-bullet" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
