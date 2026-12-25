import { Shell } from "@/components/shell";
import { siteDescription } from "@/lib/site";

export default function Page() {
  return (
    <Shell>
      <h1 className="giant mt-8 max-w-[14ch]">Meetups and conferences</h1>
      <p className="mt-6 max-w-[55ch] text-xl">{siteDescription}</p>
      <p className="mt-6 max-w-[55ch] text-muted">The list of events is being built.</p>
    </Shell>
  );
}
