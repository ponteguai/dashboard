import type { Metadata } from "next";
import { ChannelsManager } from "@/components/whatsapp/channels-manager";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { agents, channels } from "@/lib/api/assistant";
import { stores } from "@/lib/api/stores";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Canais" };

export default async function ChannelsPage() {
  const session = await getSession();
  const tenantId = session.tenant.tenantId;
  const [channelList, storeList, agentList] = await Promise.all([channels.list(tenantId), stores.list(tenantId), agents.list(tenantId)]);
  const canManage = session.can("channels:manage");

  return (
    <>
      <PageHeader title="Canais" description="Números de WhatsApp conectados às suas lojas." />
      {!canManage ? <Alert tone="info" className="mb-4">Somente proprietários e administradores conectam ou alteram canais.</Alert> : null}
      <ChannelsManager
        channels={channelList}
        stores={storeList.map(({ id, name }) => ({ id, name }))}
        agents={agentList.map(({ id, name, active }) => ({ id, name, active }))}
        canManage={canManage}
      />
    </>
  );
}
