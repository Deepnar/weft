import type { Metadata } from "next";
import { RuleEditor } from "@/features/rules/RuleEditor";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Rules" };

export default function RulesPage() {
  return (
    <>
      <PageHeader title="Rules">These apply to every class. A class can have more of its own, on its setup page.</PageHeader>
      <RuleEditor profileId={null} />
    </>
  );
}
