import { InboxScreen } from "@/features/messages/components/inbox-screen";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InboxScreen side="guest" conversationId={id} />;
}
