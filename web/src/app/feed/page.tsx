import { paths, stats } from "@/lib/data";
import Feed from "./Feed";

export const metadata = { title: "Your feed · Career Engine" };

export default function Page() {
  return <Feed pathNames={Object.fromEntries(paths().map((p) => [p.id, p.name]))} asOf={stats().asOf} />;
}
