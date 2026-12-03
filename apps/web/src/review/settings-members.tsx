import {useEffect, useState} from "react";

import { api, type InstallationMember } from "@/api/client";
import {
  ConfirmDialog,
  ErrorState,
  LoadingState,
  PageHeader,
  resolveListState,
  StatusBadge,
} from "@/components/product";
import { Button } from "@/components/ui/button";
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
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { settingsText } from "@/i18n/messages/settings";
import { errorMessage, formatTimestamp } from "@/lib/presentation";

/** Administrator-only installation member lifecycle surface. */
export function MembersScreen() {
  const [members, setMembers] = useState<readonly InstallationMember[]>([]);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [actionError, setActionError] = useState<Error | null>(null);
  const [admitError, setAdmitError] = useState<Error | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const [admitOpen, setAdmitOpen] = useState(false);
  const [deactivating, setDeactivating] = useState<InstallationMember | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"administrator" | "member">("member");

  const load = async () => {
    setLoadError(null);
    try {
      setMembers(await api.members());
      setLoaded(true);
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught : new Error(settingsText.members.listFailed));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const resetAdmitForm = () => {
    setDisplayName("");
    setEmail("");
    setRole("member");
    setAdmitError(null);
  };

  const admit = async () => {
    setPending(true);
    setAdmitError(null);
    try {
      await api.admitMember(displayName, email, role);
      resetAdmitForm();
      setAdmitOpen(false);
      await load();
    } catch (caught) {
      // The dialog keeps what was entered so the admission can be retried.
      setAdmitError(caught instanceof Error ? caught : new Error(settingsText.members.admitFailed));
    } finally {
      setPending(false);
    }
  };

  const deactivate = async (memberId: string) => {
    setPending(true);
    setActionError(null);
    try {
      await api.deactivateMember(memberId);
      setDeactivating(null);
      await load();
    } catch (caught) {
      setDeactivating(null);
      setActionError(caught instanceof Error ? caught : new Error(settingsText.members.deactivateFailed));
    } finally {
      setPending(false);
    }
  };

  const state = resolveListState({error: loadError, itemCount: members.length, loaded});

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        actions={(
          <Dialog
            onOpenChange={(open) => {
              if (pending) return;
              setAdmitOpen(open);
              if (!open) resetAdmitForm();
            }}
            open={admitOpen}
          >
            <DialogTrigger render={<Button type="button" />}>{settingsText.members.admitMember}</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{settingsText.members.admitMember}</DialogTitle>
                <DialogDescription>
                  {settingsText.members.admitDescription}
                </DialogDescription>
              </DialogHeader>
              {admitError === null ? null : (
                <p className="text-sm text-destructive" role="alert">{errorMessage(admitError)}</p>
              )}
              <div className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="member-name">{settingsText.members.displayName}</Label>
                  <Input
                    id="member-name"
                    maxLength={200}
                    onChange={(event) => setDisplayName(event.currentTarget.value)}
                    value={displayName}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="member-email">{settingsText.members.email}</Label>
                  <Input
                    id="member-email"
                    maxLength={320}
                    onChange={(event) => setEmail(event.currentTarget.value)}
                    type="email"
                    value={email}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="member-role">{settingsText.members.role}</Label>
                  <NativeSelect
                    className="w-full"
                    id="member-role"
                    onChange={(event) => {
                      setRole(event.currentTarget.value === "administrator"
                        ? "administrator"
                        : "member");
                    }}
                    value={role}
                  >
                    <NativeSelectOption value="member">{settingsText.members.roleOptionMember}</NativeSelectOption>
                    <NativeSelectOption value="administrator">
                      {settingsText.members.roleOptionAdministrator}
                    </NativeSelectOption>
                  </NativeSelect>
                </div>
              </div>
              <DialogFooter>
                <Button disabled={pending} onClick={() => { setAdmitOpen(false); resetAdmitForm(); }} type="button" variant="outline">
                  {settingsText.members.cancel}
                </Button>
                <Button
                  disabled={pending || displayName.trim() === "" || email.trim() === ""}
                  onClick={() => void admit()}
                  type="button"
                >
                  {pending ? settingsText.members.admitting : settingsText.members.admitMember}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
        description={settingsText.members.description}
        title={settingsText.members.title}
      />

      {actionError === null || state === "error" ? null : <ErrorState error={actionError} />}
      {state === "loading"
        ? (
          <LoadingState
            description={settingsText.members.loadingDescription}
            title={settingsText.members.loadingTitle}
          />
        )
        : state === "error" && loadError !== null
          ? <ErrorState error={loadError} onRetry={() => void load()} />
          : (
          <div className="overflow-x-auto">
            <table aria-label={settingsText.members.tableLabel} className="as-stack-table w-full min-w-3xl text-left text-sm">
              <thead className="border-b text-sm text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">{settingsText.members.columnMember}</th>
                  <th className="px-4 py-3 font-medium">{settingsText.members.columnRole}</th>
                  <th className="px-4 py-3 font-medium">{settingsText.members.columnStatus}</th>
                  <th className="px-4 py-3 font-medium">{settingsText.members.columnAdmitted}</th>
                  <th className="px-4 py-3 text-right font-medium">{settingsText.members.columnActions}</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr className="border-b last:border-b-0" key={member.id}>
                    <td className="px-4 py-4">
                      <p className="font-heading font-semibold">{member.displayName}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{member.email}</p>
                    </td>
                    <td className="px-4 py-4 capitalize">{settingsText.members.roleValue[member.role]}</td>
                    <td className="px-4 py-4">
                      <StatusBadge tone={member.status === "active" ? "primary" : "neutral"}>
                        {settingsText.members.statusValue[member.status]}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-muted-foreground">
                      {formatTimestamp(member.createdAt)}
                    </td>
                    <td className="px-4 py-4 text-right">
                      {member.status === "inactive"
                        ? null
                        : (
                          <Button
                            className="text-[var(--color-bad)] hover:text-[var(--color-bad)]"
                            disabled={pending}
                            onClick={() => setDeactivating(member)}
                            size="xs"
                            type="button"
                            variant="outline"
                          >
                            {settingsText.members.deactivate}
                          </Button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      <ConfirmDialog
        confirmLabel={settingsText.members.deactivateMember}
        description={deactivating === null ? "" : settingsText.members.deactivateDescription(deactivating.displayName)}
        onConfirm={() => { if (deactivating !== null) void deactivate(deactivating.id); }}
        onOpenChange={(open) => { if (!open) setDeactivating(null); }}
        open={deactivating !== null}
        pending={pending}
        pendingLabel={settingsText.members.deactivating}
        title={settingsText.members.deactivateTitle}
      />
    </div>
  );
}
