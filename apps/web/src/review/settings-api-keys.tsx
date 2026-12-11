import {useEffect, useRef, useState} from "react";
import {HugeiconsIcon} from "@hugeicons/react";
import {Key01Icon} from "@hugeicons/core-free-icons";

import {
  api,
  type InstallationMember,
  type IssuedApiKey,
  type ManagedApiKey,
  type PrincipalCapability,
} from "@/api/client";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  resolveListState,
  StatusBadge,
} from "@/components/product";
import { Button, buttonVariants } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {Select} from "@/components/ui/select";
import { settingsText } from "@/i18n/messages/settings";
import { errorMessage, formatTimestamp } from "@/lib/presentation";

const capabilities: readonly {
  readonly description: string;
  readonly label: string;
  readonly value: PrincipalCapability;
}[] = [
  { ...settingsText.apiKeys.capability.readArtifacts, value: "artifact:read" },
  { ...settingsText.apiKeys.capability.createArtifacts, value: "artifact:create" },
  { ...settingsText.apiKeys.capability.publishVersions, value: "artifact:publish:any" },
  { ...settingsText.apiKeys.capability.manageArtifacts, value: "artifact:manage:any" },
  { ...settingsText.apiKeys.capability.issueContentSessions, value: "content-session:issue" },
  { ...settingsText.apiKeys.capability.manageProjects, value: "project:manage" },
  { ...settingsText.apiKeys.capability.connectAgents, value: "agent:connect" },
  { ...settingsText.apiKeys.capability.manageComments, value: "comment:write" },
];

/** Format one instant as the browser's local wall-clock minute value. */
export function formatDatetimeLocalMinimum(now: Date): string {
  const localMilliseconds = now.getTime() - now.getTimezoneOffset() * 60_000;
  return new Date(localMilliseconds).toISOString().slice(0, 16);
}

/** Administrator-only managed API key issuance and lifecycle surface. */
export function ApiKeysScreen() {
  const [apiKeys, setApiKeys] = useState<readonly ManagedApiKey[]>([]);
  const [members, setMembers] = useState<readonly InstallationMember[]>([]);
  const [issued, setIssued] = useState<IssuedApiKey | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [revoking, setRevoking] = useState<ManagedApiKey | null>(null);
  const [rotating, setRotating] = useState<ManagedApiKey | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);
  const [issueError, setIssueError] = useState<Error | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState("");
  const [expiration, setExpiration] = useState("");
  const [memberId, setMemberId] = useState("");
  const [selectedCapabilities, setSelectedCapabilities] = useState<
    readonly PrincipalCapability[]
  >([]);

  const load = async () => {
    setLoadError(null);
    try {
      const [loadedKeys, loadedMembers] = await Promise.all([
        api.apiKeys(),
        api.members(),
      ]);
      setApiKeys(loadedKeys);
      setMembers(loadedMembers);
      setLoaded(true);
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught : new Error(settingsText.apiKeys.listFailed));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleCapability = (capability: PrincipalCapability, checked: boolean) => {
    setSelectedCapabilities((current) => checked
      ? [...current, capability]
      : current.filter((candidate) => candidate !== capability));
  };

  const resetIssueForm = () => {
    setName("");
    setExpiration("");
    setMemberId("");
    setSelectedCapabilities([]);
    setIssueError(null);
  };

  const issue = async () => {
    setPending(true);
    setIssueError(null);
    try {
      const expirationDate = new Date(expiration);
      const result = await api.issueApiKey(
        name,
        expirationDate.toISOString(),
        selectedCapabilities,
        memberId === "" ? undefined : memberId,
      );
      setIssueOpen(false);
      setIssued(result);
      resetIssueForm();
      await load();
    } catch (caught) {
      // The form stays open with what was entered, so the issue can be retried.
      setIssueError(caught instanceof Error ? caught : new Error(settingsText.apiKeys.issueFailed));
    } finally {
      setPending(false);
    }
  };

  const rotate = async (keyId: string) => {
    setPending(true);
    setActionError(null);
    try {
      const replacement = await api.rotateApiKey(keyId);
      setRotating(null);
      setIssued(replacement);
      await load();
    } catch (caught) {
      setRotating(null);
      setActionError(caught instanceof Error ? caught : new Error(settingsText.apiKeys.rotateFailed));
    } finally {
      setPending(false);
    }
  };

  const revoke = async (keyId: string) => {
    setPending(true);
    setActionError(null);
    try {
      await api.revokeApiKey(keyId);
      setRevoking(null);
      await load();
    } catch (caught) {
      setRevoking(null);
      setActionError(caught instanceof Error ? caught : new Error(settingsText.apiKeys.revokeFailed));
    } finally {
      setPending(false);
    }
  };

  const ownerName = (apiKey: ManagedApiKey): string => {
    if (apiKey.principalKind === "service") return settingsText.apiKeys.servicePrincipal;
    return members.find((member) => member.id === apiKey.principalId)?.displayName
      ?? settingsText.apiKeys.memberOwner;
  };

  const state = resolveListState({error: loadError, itemCount: apiKeys.length, loaded});

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        actions={(
          <Dialog
            onOpenChange={(open) => {
              if (pending) return;
              setIssueOpen(open);
              if (!open) resetIssueForm();
            }}
            open={issueOpen}
          >
            <DialogTrigger render={<Button type="button" />}>{settingsText.apiKeys.issueApiKey}</DialogTrigger>
            <DialogContent className="sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>{settingsText.apiKeys.issueApiKey}</DialogTitle>
                <DialogDescription>
                  {settingsText.apiKeys.issueDescription}
                </DialogDescription>
              </DialogHeader>
              {issueError === null ? null : (
                <p className="text-sm text-destructive" role="alert">{errorMessage(issueError)}</p>
              )}
              <div className="grid max-h-[60svh] gap-5 overflow-y-auto pr-1">
                <div className="grid gap-2">
                  <Label htmlFor="api-key-name">{settingsText.apiKeys.name}</Label>
                  <Input
                    id="api-key-name"
                    maxLength={200}
                    onChange={(event) => setName(event.currentTarget.value)}
                    value={name}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="api-key-expiration">{settingsText.apiKeys.expiresAt}</Label>
                  <Input
                    id="api-key-expiration"
                    min={formatDatetimeLocalMinimum(new Date())}
                    onChange={(event) => setExpiration(event.currentTarget.value)}
                    type="datetime-local"
                    value={expiration}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="api-key-owner">{settingsText.apiKeys.owner}</Label>
                  <Select
                    className="w-full"
                    id="api-key-owner"
                    onValueChange={setMemberId}
                    options={[
                      {label: settingsText.apiKeys.servicePrincipal, value: ""},
                      ...members.filter((member) => member.status === "active").map((member) => ({
                        label: `${member.displayName} · ${member.email}`,
                        value: member.id,
                      })),
                    ]}
                    value={memberId}
                  />
                </div>
                <fieldset className="grid gap-2">
                  <legend className="mb-2 text-sm font-medium">{settingsText.apiKeys.capabilities}</legend>
                  {/* One list with dividers, not a card per option (audit UI-17). */}
                  <div className="divide-y border-y">
                    {capabilities.map((capability) => {
                      const checked = selectedCapabilities.includes(capability.value);
                      return (
                        <label
                          className="group/field grid cursor-pointer grid-cols-[auto_1fr] gap-x-3 py-3"
                          key={capability.value}
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(next) => toggleCapability(capability.value, next)}
                          />
                          <span>
                            <span className="block text-sm font-medium">{capability.label}</span>
                            <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                              {capability.description}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
              <DialogFooter>
                <Button disabled={pending} onClick={() => { setIssueOpen(false); resetIssueForm(); }} type="button" variant="outline">
                  {settingsText.apiKeys.cancel}
                </Button>
                <Button
                  disabled={pending
                    || name.trim() === ""
                    || expiration === ""
                    || selectedCapabilities.length === 0}
                  onClick={() => void issue()}
                  type="button"
                >
                  {pending ? settingsText.apiKeys.issuing : settingsText.apiKeys.issueApiKey}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
        description={settingsText.apiKeys.description}
        title={settingsText.apiKeys.title}
      />

      <IssuedKeyBanner issued={issued} onDiscard={() => setIssued(null)} />
      {actionError === null || state === "error" ? null : <ErrorState error={actionError} />}
      {state === "loading"
        ? <LoadingState description={settingsText.apiKeys.loadingDescription} title={settingsText.apiKeys.loadingTitle} />
        : state === "error" && loadError !== null
          ? <ErrorState error={loadError} onRetry={() => void load()} />
          : state === "empty"
            ? (
              <EmptyState
                action={<Button onClick={() => setIssueOpen(true)} type="button" variant="outline">{settingsText.apiKeys.emptyAction}</Button>}
                description={settingsText.apiKeys.emptyDescription}
                icon={Key01Icon}
                title={settingsText.apiKeys.emptyTitle}
              />
            )
            : (
              // The same table as Members and Projects (ARTSV-34 decision 6).
              <div className="overflow-x-auto">
                <table aria-label={settingsText.apiKeys.tableLabel} className="as-stack-table w-full min-w-3xl text-left text-sm">
                  <thead className="border-b text-sm text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">{settingsText.apiKeys.columnKey}</th>
                      <th className="px-4 py-3 font-medium">{settingsText.apiKeys.columnOwner}</th>
                      <th className="px-4 py-3 font-medium">{settingsText.apiKeys.columnCapabilities}</th>
                      <th className="px-4 py-3 font-medium">{settingsText.apiKeys.columnStatus}</th>
                      <th className="px-4 py-3 font-medium">{settingsText.apiKeys.columnCreated}</th>
                      <th className="px-4 py-3 font-medium">{settingsText.apiKeys.columnExpires}</th>
                      <th className="px-4 py-3 text-right font-medium">{settingsText.apiKeys.columnActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apiKeys.map((apiKey) => (
                      <tr className="border-b align-top last:border-b-0" key={apiKey.id}>
                        <td className="px-4 py-4">
                          <p className="font-heading font-semibold">{apiKey.name}</p>
                          {/* Not a code element: only the one-time secret is shown as code. */}
                          <p className="mt-1 max-w-64 truncate font-mono text-xs text-muted-foreground" title={apiKey.prefix}>
                            {apiKey.prefix}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">{ownerName(apiKey)}</td>
                        <td className="px-4 py-4">
                          <div className="flex max-w-80 flex-wrap gap-1.5">
                            {apiKey.capabilities.map((capability) => (
                              <StatusBadge key={capability}>{capability}</StatusBadge>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <StatusBadge tone={apiKey.revokedAt === null ? "primary" : "danger"}>
                            {apiKey.revokedAt === null ? settingsText.apiKeys.active : settingsText.apiKeys.revoked}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-muted-foreground">
                          <time dateTime={apiKey.createdAt}>{formatTimestamp(apiKey.createdAt)}</time>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-muted-foreground">
                          <time dateTime={apiKey.expiresAt}>{formatTimestamp(apiKey.expiresAt)}</time>
                        </td>
                        <td className="px-4 py-4">
                          {apiKey.revokedAt === null
                            ? (
                              <div className="flex justify-end gap-2">
                                <Button
                                  disabled={pending}
                                  onClick={() => setRotating(apiKey)}
                                  size="xs"
                                  type="button"
                                  variant="outline"
                                >
                                  {settingsText.apiKeys.rotate}
                                </Button>
                                <Button
                                  className="text-[var(--color-bad)] hover:text-[var(--color-bad)]"
                                  disabled={pending}
                                  onClick={() => setRevoking(apiKey)}
                                  size="xs"
                                  type="button"
                                  variant="outline"
                                >
                                  {settingsText.apiKeys.revoke}
                                </Button>
                              </div>
                            )
                            : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

      {/* Rotation ends the old key at once and cannot be undone, so it confirms (ARTSV-34 decision 5). */}
      <ConfirmDialog
        confirmLabel={settingsText.apiKeys.rotate}
        description={settingsText.apiKeys.rotateDescription}
        onConfirm={() => { if (rotating !== null) void rotate(rotating.id); }}
        onOpenChange={(open) => { if (!open) setRotating(null); }}
        open={rotating !== null}
        pending={pending}
        pendingLabel={settingsText.apiKeys.rotating}
        title={rotating === null ? "" : settingsText.apiKeys.rotateTitle(rotating.name)}
      />
      <ConfirmDialog
        confirmLabel={settingsText.apiKeys.revokeApiKey}
        description={revoking === null ? "" : settingsText.apiKeys.revokeDescription(revoking.name)}
        onConfirm={() => { if (revoking !== null) void revoke(revoking.id); }}
        onOpenChange={(open) => { if (!open) setRevoking(null); }}
        open={revoking !== null}
        pending={pending}
        pendingLabel={settingsText.apiKeys.revoking}
        title={revoking === null ? "" : settingsText.apiKeys.revokeTitle(revoking.name)}
      />
    </div>
  );
}

/**
 * The new key's secret, once, at the top of the page (ARTSV-59.23, after the
 * 21st API Key Manager): the token, Copy, and "I stored it". Dismissing it
 * drops the secret from the page for good; the list keeps only its prefix.
 */
function IssuedKeyBanner({
  issued,
  onDiscard,
}: {
  readonly issued: IssuedApiKey | null;
  readonly onDiscard: () => void;
}) {
  const banner = useRef<HTMLElement>(null);
  useEffect(() => {
    if (issued !== null) banner.current?.focus();
  }, [issued]);
  if (issued === null) return null;
  return (
    <section
      aria-labelledby="api-key-secret-title"
      className="as-key-secret"
      ref={banner}
      tabIndex={-1}
    >
      <HugeiconsIcon aria-hidden="true" className="as-key-secret__icon" icon={Key01Icon} size={18} strokeWidth={1.8} />
      <div className="as-key-secret__body">
        <h2 id="api-key-secret-title">{settingsText.apiKeys.copyNowTitle}</h2>
        <p>{settingsText.apiKeys.copyNowDescription}</p>
        <div className="as-key-secret__value" data-slot="input-group">
          <code>{issued.token}</code>
          <CopyButton
            className={buttonVariants({className: "h-auto shrink-0 rounded-none border-y-0 border-r-0", size: "sm", variant: "outline"})}
            copiedLabel={settingsText.apiKeys.copied}
            label={settingsText.apiKeys.copyApiKey}
            text={(copied) => (copied ? settingsText.apiKeys.copied : settingsText.apiKeys.copyApiKey)}
            value={issued.token}
          />
        </div>
      </div>
      <Button className="as-key-secret__done" onClick={onDiscard} size="sm" type="button">
        {settingsText.apiKeys.stored}
      </Button>
    </section>
  );
}
