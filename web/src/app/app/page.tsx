import type { Metadata } from "next";
import GetApp from "./GetApp";

export const metadata: Metadata = {
  title: "Get the GradRise app for iPhone, Android, Mac and Windows",
  description: "Put GradRise on your phone or computer. It opens like any other app, with your matches, tracker and calendar one tap away.",
  alternates: { canonical: "/app" },
};

export default function Page() {
  return <GetApp />;
}
