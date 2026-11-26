import { companies, paths, seasons } from "@/lib/data";
import { firmTimings } from "@/lib/calitems";
import CalendarView from "./CalendarView";

export const metadata = { title: "Calendar · GradRise" };

export default function Page() {
  return <CalendarView seasons={seasons()} firms={firmTimings(companies())} pathNames={Object.fromEntries(paths().map((p) => [p.id, p.name]))} />;
}
