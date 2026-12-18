import { PixelGrid } from "./PixelGrid";
import { ProbabilityBars } from "./ProbabilityBars";

type Props = {
  input: Uint8Array;
  maps: Uint8Array[];
  pooled: Uint8Array[];
  probabilities: number[];
  predicted: number;
  label?: number;
};

function Stage({ title, shape, children }: { title: string; shape: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-zinc-300">
        {title} <span className="font-normal text-zinc-500">{shape}</span>
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

const Arrow = () => (
  <span aria-hidden className="self-center text-zinc-600 max-sm:rotate-90">
    →
  </span>
);

/** One digit's trip through the network, layer by layer, as flat images: the 3D scene's 2D twin. */
export function LayerStrip({ input, maps, pooled, probabilities, predicted, label }: Props) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-3">
      <Stage title="Input" shape="28×28">
        <PixelGrid pixels={input} size={28} label="The digit the network reads" className="w-20" />
      </Stage>
      <Arrow />
      <Stage title="8 filters" shape="26×26 each">
        <div className="grid w-40 grid-cols-4 gap-1">
          {maps.map((map, i) => (
            <PixelGrid key={i} pixels={map} size={26} tone="cyan" label={`What filter ${i + 1} found`} className="w-full" />
          ))}
        </div>
      </Stage>
      <Arrow />
      <Stage title="Pooled" shape="13×13 each">
        <div className="grid w-28 grid-cols-4 gap-1">
          {pooled.map((map, i) => (
            <PixelGrid key={i} pixels={map} size={13} tone="emerald" label={`Filter ${i + 1} after pooling`} className="w-full" />
          ))}
        </div>
      </Stage>
      <Arrow />
      <Stage title="Scores" shape="10">
        <ProbabilityBars probabilities={probabilities} predicted={predicted} label={label} className="w-56" />
      </Stage>
    </div>
  );
}
