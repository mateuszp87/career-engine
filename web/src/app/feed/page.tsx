import { pathInfo, stats } from "@/lib/data";
import Feed from "./Feed";

export const metadata = { title: "Your feed · GradRise" };

export default function Page() {
  return <Feed info={pathInfo()} asOf={stats().asOf} />;
}
