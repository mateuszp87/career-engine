import { openByPath, pathInfo, paths, seasons, stats } from "@/lib/data";
import Home from "./Home";

export default function Page() {
  const adj = Object.fromEntries(paths().map((p) => [p.id, p.adjacent]));
  return <Home seasons={seasons()} info={pathInfo()} adjacent={adj} open={openByPath()} stats={stats()} />;
}
