import type { Metadata } from "next";
import { paths } from "@/lib/data";
import ResumeGrader from "./ResumeGrader";

export const metadata: Metadata = {
  title: "Resume grader for students: a score, and the exact lines to fix",
  description: "Upload your resume and get a score out of 100. Every point taken off shows the exact line and what to change. Read on your device, never uploaded.",
  alternates: { canonical: "/resume" },
};

export default function Page() {
  return <ResumeGrader paths={paths()} />;
}
