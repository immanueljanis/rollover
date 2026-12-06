import { ASSETS, CLIENTS } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

const CLIENTS_VEIL = "linear-gradient(180deg, #F5F5F5 7.94%, rgba(245,245,245,0) 33.803%, rgba(245,245,245,0) 60%)";
const PARAGRAPH_OPACITY = 0.7;

function ClientLogo({ name }: (typeof CLIENTS.logos)[number]) {
  return (
    <div
      data-arche="Client Logo"
      className="arche-hover relative flex h-[80px] w-[201px] shrink-0 items-center justify-center p-[30px] phone:w-[150px]"
    >
      <Square />
      <span className="arche-logo-img arche-mono relative w-[141px] text-center text-[18px] leading-[22px] font-semibold whitespace-nowrap text-black uppercase phone:w-[90px] phone:text-[13px] phone:leading-[16px]">
        {name}
      </span>
    </div>
  );
}

export function Clients() {
  return (
    <section
      id="clients"
      data-arche="Clients Section"
      className="relative isolate flex h-[120vh] w-full flex-col items-center px-[30px] py-[100px] tablet:h-[114.444vh] phone:h-[134.479vh] phone:justify-center phone:px-[15px]"
    >
      <div
        data-arche="Background Image"
        className="absolute inset-x-0 top-0 h-[925px] tablet:top-[78%] tablet:right-auto tablet:left-[-1px] tablet:h-[544px] tablet:w-[811px] tablet:-translate-y-1/2 phone:top-[calc(76.407%-239px)] phone:h-[478px] phone:px-[1px]"
      >
        <HalftoneImage src={ASSETS.clients} width={1672} height={941} className="object-contain object-bottom" />
        <div
          aria-hidden
          className="absolute inset-0 z-[1] phone:bottom-auto phone:h-[238px]"
          style={{ background: CLIENTS_VEIL }}
        />
        <TextReveal
          text={CLIENTS.body}
          preset="bodyLine"
          restOpacity={PARAGRAPH_OPACITY}
          phoneFade={{ delay: 0.6, opacity: PARAGRAPH_OPACITY }}
          className="arche-body arche-op70 absolute bottom-[97px] left-[53px] z-[2] w-[668px] tablet:top-[53%] tablet:bottom-auto tablet:left-[31px] tablet:w-[653px] tablet:-translate-y-1/2 phone:bottom-[105px] phone:left-[15px] phone:w-[314px]"
        />
      </div>
      <div
        data-arche="Content"
        className="relative flex w-[1335px] shrink-0 flex-col gap-[24px] pt-[48px] pb-[20px] tablet:w-full phone:w-full"
      >
        <Eyebrow text={CLIENTS.eyebrow} />
        <div data-arche="Heading" className="flex flex-col gap-[10px]">
          <TextReveal
            as="h2"
            text={CLIENTS.title}
            preset="heading"
            className="arche-h2 w-[885px] max-w-full text-black tablet:w-[535px] phone:w-full"
          />
        </div>
        <div
          data-arche="Logo"
          className="flex justify-between pt-[50px] pb-[30px] tablet:grid tablet:grid-cols-3 tablet:justify-items-center tablet:gap-[50px] tablet:py-[100px] phone:grid phone:w-[360px] phone:grid-cols-2 phone:justify-items-center phone:gap-x-0 phone:gap-y-[57px]"
        >
          {CLIENTS.logos.map((logo) => (
            <ClientLogo key={logo.name} {...logo} />
          ))}
        </div>
      </div>
    </section>
  );
}
