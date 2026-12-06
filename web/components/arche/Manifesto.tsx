import { ASSETS, MANIFESTO } from "./content";
import { ManifestoCard } from "./ManifestoCard";
import { Eyebrow } from "./primitives/Eyebrow";
import { HalftoneImage } from "./primitives/HalftoneImage";

const TOP_FADE = "linear-gradient(180deg, #F5F5F5 0%, rgba(245,245,245,0) 10.345%, rgba(245,245,245,0) 52.586%)";
const BOTTOM_FADE = "linear-gradient(180deg, #F5F5F5 2.155%, rgba(245,245,245,0) 15.517%, rgba(245,245,245,0) 52.586%)";

export function Manifesto() {
  return (
    <section
      id="manifesto"
      data-arche="Manifesto Section"
      className="relative isolate flex h-[100vh] w-full flex-col items-center justify-center overflow-hidden px-[30px] pt-[100px] pb-[200px] tablet:pb-[100px] phone:pt-[250px] phone:pb-[200px]"
    >
      <div
        data-arche="Background Image"
        className="absolute inset-0 flex gap-[10px] tablet:top-auto tablet:right-auto tablet:left-[-1px] tablet:h-[72.963vh] tablet:w-[811px] phone:top-auto phone:h-[91%] phone:gap-0 phone:px-[1px]"
      >
        <div className="relative flex-1 overflow-hidden">
          <HalftoneImage src={ASSETS.manifestoLeft} width={349} height={941} className="object-contain object-left phone:object-cover" />
        </div>
        <div className="relative flex-1 overflow-hidden">
          <HalftoneImage src={ASSETS.manifestoRight} width={349} height={941} className="object-contain object-right phone:object-cover" />
        </div>
        <div aria-hidden className="absolute inset-0 z-[1]" style={{ background: TOP_FADE }} />
        <div aria-hidden className="absolute inset-0 z-[1] rotate-180" style={{ background: BOTTOM_FADE }} />
      </div>
      <div
        data-arche="Content"
        className="relative z-[1] flex w-[1335px] shrink-0 flex-col items-center gap-[100px] pt-[48px] pb-[20px] tablet:w-full tablet:gap-[50px] phone:w-full phone:gap-[50px]"
      >
        <div data-arche="Content" className="flex w-full flex-col items-center gap-[24px]">
          <Eyebrow text={MANIFESTO.eyebrow} mode="static" />
          <div data-arche="Heading" className="flex w-full flex-col items-center gap-[10px]">
            <h2 className="arche-h2 w-[840px] text-center text-black tablet:w-[558px] phone:w-[318px]">{MANIFESTO.title}</h2>
          </div>
        </div>
        <ManifestoCard />
      </div>
    </section>
  );
}
