import { paths, seasons, stats } from "@/lib/data";
import Home from "./Home";

export default function Page() {
  return <Home seasons={seasons()} pathNames={Object.fromEntries(paths().map((p) => [p.id, p.name]))} stats={stats()} />;
}
