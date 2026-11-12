import { paths, seasons } from "@/lib/data";
import CalendarView from "./CalendarView";

export const metadata = { title: "Calendar · GradRise" };

export default function Page() {
  return <CalendarView seasons={seasons()} pathNames={Object.fromEntries(paths().map((p) => [p.id, p.name]))} />;
}
