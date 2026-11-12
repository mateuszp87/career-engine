import { companies, paths } from "@/lib/data";
import ProfileForm from "./ProfileForm";

export const metadata = { title: "Your setup · Career Engine" };

export default function Page() {
  const names = Object.values(companies()).map((c) => c.name).sort((a, b) => a.localeCompare(b));
  const industries = [...new Set(Object.values(companies()).map((c) => c.industry).filter(Boolean))].sort();
  return <ProfileForm paths={paths()} companyNames={names} industries={industries} />;
}
