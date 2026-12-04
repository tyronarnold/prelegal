import { CheckIcon, SaveIcon } from "@/components/ui/icons";
import { secondaryButton } from "@/components/ui/styles";

/**
 * Saves the open document to the user's account. Signed-out users are offered a way to sign in
 * first instead. Once saved, it shows "Saved" until the document changes again.
 */
export function SaveDocumentButton({
  signedIn,
  isSaved,
  hasChanges,
  saving,
  onSave,
  onSignIn,
}: {
  signedIn: boolean;
  /** Whether the document has been saved before (so saving updates it). */
  isSaved: boolean;
  /** Whether it has changed since it was last saved (always true before the first save). */
  hasChanges: boolean;
  saving: boolean;
  onSave: () => void;
  onSignIn: () => void;
}) {
  if (!signedIn) {
    return (
      <button type="button" onClick={onSignIn} className={secondaryButton}>
        <SaveIcon />
        Sign in to save
      </button>
    );
  }
  if (saving) {
    return (
      <button type="button" disabled className={secondaryButton}>
        <SaveIcon />
        Saving…
      </button>
    );
  }
  if (isSaved && !hasChanges) {
    return (
      <button type="button" disabled className={`${secondaryButton} disabled:opacity-100`}>
        <CheckIcon className="size-4 text-emerald-600" />
        Saved
      </button>
    );
  }
  return (
    <button type="button" onClick={onSave} className={secondaryButton}>
      <SaveIcon />
      {isSaved ? "Save changes" : "Save"}
    </button>
  );
}
