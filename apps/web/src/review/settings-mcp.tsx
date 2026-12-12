import {useCallback, useState} from "react";

import {PageHeader} from "@/components/product";
import {ButtonLink, buttonVariants} from "@/components/ui/button";
import {CopyButton} from "@/components/ui/copy-button";
import {settingsText} from "@/i18n/messages/settings";

/** Explain the supported local and team MCP connection paths for this installation. */
export function McpScreen({administrator}: {readonly administrator: boolean}) {
  const [failure, setFailure] = useState<string | null>(null);
  const mcpAddress = `${window.location.origin}/mcp`;
  const reportFailure = useCallback(() => setFailure(settingsText.mcp.copyFailed), []);
  const clearFailure = useCallback(() => setFailure(null), []);
  const copyHandlers = {onCopied: clearFailure, onError: reportFailure};

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        description={settingsText.mcp.description}
        title={settingsText.mcp.title}
      />

      {failure === null ? null : (
        <p className="rounded-[var(--radius-pill)] border border-destructive px-4 py-3 text-sm text-destructive" role="alert">
          {failure}
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <ConnectionCard
          description={settingsText.mcp.localDescription}
          title={settingsText.mcp.localTitle}
        >
          <CopyableValue
            {...copyHandlers}
            label={settingsText.mcp.copyLocalCommand}
            value="artifactserver connect"
          />
          <p className="text-xs leading-5 text-muted-foreground text-pretty">
            {settingsText.mcp.clientHintLead}<code>codex</code>{settingsText.mcp.clientHintSeparator}<code>claude</code>
            {settingsText.mcp.clientHintSeparator}<code>cursor</code>{settingsText.mcp.clientHintLastSeparator}<code>vscode</code>
            {settingsText.mcp.clientHintEnd}
          </p>
        </ConnectionCard>

        <ConnectionCard
          description={settingsText.mcp.remoteDescription}
          title={settingsText.mcp.remoteTitle}
        >
          <CopyableValue
            {...copyHandlers}
            label={settingsText.mcp.copyRemoteAddress}
            value={mcpAddress}
          />
          <p className="text-xs leading-5 text-muted-foreground text-pretty">
            {settingsText.mcp.remoteHint}
          </p>
          {administrator ? (
            <ButtonLink className="justify-self-start" href="/review/settings/api-keys" size="xs" variant="outline">
              {settingsText.mcp.manageApiKeys}
            </ButtonLink>
          ) : null}
        </ConnectionCard>
      </div>

      <section className="grid gap-4 rounded-[var(--radius-card)] border bg-card p-5" aria-labelledby="mcp-after-connection">
        <header className="grid gap-1">
          <h2 className="font-heading text-base font-semibold text-balance" id="mcp-after-connection">
            {settingsText.mcp.checkHeading}
          </h2>
          <p className="max-w-3xl text-sm leading-6 text-muted-foreground text-pretty">
            {settingsText.mcp.checkDescription}
          </p>
        </header>
        <CopyableValue
          {...copyHandlers}
          label={settingsText.mcp.copyCheckCommand}
          value="artifactserver doctor"
        />
        <p className="text-xs leading-5 text-muted-foreground text-pretty">
          {settingsText.mcp.disconnectLead}<code>artifactserver disconnect</code>{settingsText.mcp.disconnectEnd}
        </p>
      </section>

      <section className="grid gap-4 rounded-[var(--radius-card)] border bg-card p-5" aria-labelledby="mcp-agent-skill">
        <header className="grid gap-1">
          <h2 className="font-heading text-base font-semibold text-balance" id="mcp-agent-skill">
            {settingsText.mcp.skillHeading}
          </h2>
          <p className="max-w-3xl text-sm leading-6 text-muted-foreground text-pretty">
            {settingsText.mcp.skillDescription}
          </p>
        </header>
        <CopyableValue
          {...copyHandlers}
          label={settingsText.mcp.copySkillCommand}
          value="npx skills add plannotator/artifact-server"
        />
      </section>
    </div>
  );
}

function ConnectionCard({
  children,
  description,
  title,
}: {
  readonly children: React.ReactNode;
  readonly description: string;
  readonly title: string;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-[var(--radius-card)] border bg-card p-5">
      <header className="grid gap-1.5">
        <h2 className="font-heading text-base font-semibold text-balance">{title}</h2>
        <p className="text-sm leading-6 text-muted-foreground text-pretty">{description}</p>
      </header>
      <div className="mt-auto grid gap-3">{children}</div>
    </section>
  );
}

function CopyableValue({
  label,
  onCopied,
  onError,
  value,
}: {
  readonly label: string;
  readonly onCopied: () => void;
  readonly onError: () => void;
  readonly value: string;
}) {
  return (
    // An input group from the component standard (ARTSV-32): 32px tall with its border, like every field.
    <div className="flex min-w-0 items-stretch overflow-hidden rounded-[var(--radius-pill)] border bg-[var(--color-paper-3)]" data-slot="input-group">
      <code className="flex h-[30px] min-w-0 flex-1 items-center overflow-x-auto px-3 text-xs whitespace-nowrap" tabIndex={0}>
        {value}
      </code>
      <CopyButton
        className={buttonVariants({
          className: "h-auto shrink-0 rounded-none border-y-0 border-r-0",
          size: "sm",
          variant: "outline",
        })}
        copiedLabel={settingsText.mcp.copied}
        label={label}
        onCopied={onCopied}
        onError={onError}
        text={(copied) => (copied ? settingsText.mcp.copied : settingsText.mcp.copy)}
        value={value}
      />
    </div>
  );
}
