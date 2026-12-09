import { Check, ShieldAlert, Unplug } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import type { ClientGuide, ConnectGuide, Snippet } from "@/lib/domain/ai-connect";

function CodeBlock({ snippet }: { snippet: Snippet }) {
  return (
    <figure className="space-y-1.5">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          <span className="font-medium text-foreground">{snippet.label}</span>
          {snippet.where ? <> · {snippet.where}</> : null}
        </span>
        <CopyButton value={snippet.code} ariaLabel={`Copiar: ${snippet.label}`} />
      </figcaption>
      <pre className="overflow-x-auto rounded-lg border border-border bg-secondary/60 p-3 text-xs leading-relaxed">
        <code>{snippet.code}</code>
      </pre>
    </figure>
  );
}

function ClientCard({ client }: { client: ClientGuide }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{client.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {client.warning ? <Alert tone="warning">{client.warning}</Alert> : null}
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {client.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {client.snippets.map((snippet) => (
          <CodeBlock key={snippet.label} snippet={snippet} />
        ))}
      </CardContent>
    </Card>
  );
}

function BulletCard({ title, description, items, icon }: { title: string; description?: string; items: string[]; icon: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="sm:flex-col sm:items-start">
        <CardTitle className="flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** The "Conectar IA" instructions for one MCP address. Static content: only the copy buttons are interactive. */
export function ConnectGuideView({ guide }: { guide: ConnectGuide }) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>Endereço do Ponteguai para IA</CardTitle>
          <CardDescription>Cole este endereço no cliente de IA. É o mesmo para toda a empresa e não contém senha nem chave: o login acontece no cliente.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-2">
            <code data-testid="mcp-url" className="min-w-0 flex-1 select-all break-all rounded-lg border border-border bg-secondary/60 px-3 py-2 text-sm">
              {guide.url}
            </code>
            <CopyButton value={guide.url} label="Copiar endereço" />
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby="clientes" className="space-y-3">
        <h2 id="clientes" className="text-lg font-semibold">
          Como conectar
        </h2>
        <div className="space-y-4">
          {guide.clients.map((client) => (
            <ClientCard key={client.id} client={client} />
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <BulletCard title="O que você vê ao entrar" items={guide.login} icon={<Check aria-hidden="true" className="size-4 text-success" />} />
        <BulletCard title="Como desconectar" items={guide.disconnect} icon={<Unplug aria-hidden="true" className="size-4 text-muted-foreground" />} />
      </div>

      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>Exemplos do que pedir</CardTitle>
          <CardDescription>Escreva do seu jeito. Troque os nomes, códigos e valores pelos seus.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {guide.examples.map((example) => (
              <li key={example} className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
                <q className="min-w-0 flex-1">{example}</q>
                <CopyButton value={example} size="icon-sm" ariaLabel="Copiar exemplo" />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <BulletCard title="Dicas de segurança" items={guide.safety} icon={<ShieldAlert aria-hidden="true" className="size-4 text-warning" />} />
    </div>
  );
}
