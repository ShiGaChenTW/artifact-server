import {Archive02Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {useState} from "react";

import {api, ApiError, type ArtifactDetails} from "@/api/client";
import {Button} from "@/components/ui/button";
import {serverErrorMessage} from "@/i18n/messages/common";
import {archiveBannerText} from "@/i18n/messages/archive-banner";
import {projectsText} from "@/i18n/messages/projects";
import {locale} from "@/i18n/locale";

type ArchivedArtifact = ArtifactDetails["artifact"] & {
  readonly archive: NonNullable<ArtifactDetails["artifact"]["archive"]>;
};

/** Whether Review should read this artifact as archived (ARV-008). */
export function isArchivedArtifact(artifact: ArtifactDetails["artifact"]): artifact is ArchivedArtifact {
  return artifact.archive !== null && artifact.archive !== undefined;
}

function refusal(caught: ApiError): string {
  const known: Readonly<Partial<Record<string, string>>> = projectsText.reasons;
  return known[caught.code]
    ?? (locale === "en" ? undefined : serverErrorMessage(caught.code))
    ?? archiveBannerText.failed;
}

/**
 * The read-only banner over an archived file (ARV-008, archive-spec.md
 * section 10). Unarchive is offered only to someone who may manage the file.
 */
export function ReviewArchiveBanner({
  artifact,
  canUnarchive,
  onUnarchived,
}: {
  readonly artifact: ArchivedArtifact;
  readonly canUnarchive: boolean;
  readonly onUnarchived: (artifact: ArtifactDetails["artifact"]) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unarchive = async (): Promise<void> => {
    setPending(true);
    setError(null);
    try {
      // One key per archive mark: a retry of the same request repeats it.
      const result = await api.unarchiveArtifact(artifact, `review-unarchive-${artifact.id}-${artifact.archive.archiveGroupId}`);
      onUnarchived(result.artifact);
    } catch (caught) {
      setError(caught instanceof ApiError ? refusal(caught) : archiveBannerText.failed);
    } finally {
      setPending(false);
    }
  };

  // ARTSV-59.21, after the 21st Alert With Frame Actions: an icon and the
  // explanation on the left, the action on the right, a failure under both.
  return (
    <section aria-label={archiveBannerText.label} className="as-archive-banner">
      <span aria-hidden="true" className="as-archive-banner__icon">
        <HugeiconsIcon icon={Archive02Icon} size={16} strokeWidth={1.8} />
      </span>
      <div className="as-archive-banner__text">
        <strong>{archiveBannerText.label}</strong>
        <p className="as-archive-banner__message">{archiveBannerText.message}</p>
      </div>
      {canUnarchive ? (
        <div className="as-archive-banner__actions">
          <Button disabled={pending} onClick={() => void unarchive()} size="sm" type="button" variant="outline">
            {pending ? archiveBannerText.unarchiving : archiveBannerText.unarchive}
          </Button>
        </div>
      ) : null}
      {error === null ? null : <p className="as-archive-banner__error" role="alert">{error}</p>}
    </section>
  );
}
