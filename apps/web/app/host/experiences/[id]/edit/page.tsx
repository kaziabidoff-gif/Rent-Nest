import { ExperienceEditor } from "../../../../../features/experiences/components/experience-editor";

export default async function EditExperiencePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  return <ExperienceEditor listingId={id} justSaved={saved === "1"} />;
}
