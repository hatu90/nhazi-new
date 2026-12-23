import { openMediaPicker } from "zmp-sdk/apis";
import { Button, useSnackbar } from "zmp-ui";
import { errorText } from "@/lib/i18n";

type Props = {
  label: string;
  /** How many more photos may be added. */
  room: number;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  /** Called once per chosen photo, in order. */
  onPhoto: (photo: Blob) => Promise<void>;
};

export function AddPhotos({ label, room, busy, onBusy, onPhoto }: Props) {
  const { openSnackbar } = useSnackbar();

  // The picker only returns local paths: its own `serverUploadUrl` upload cannot carry our session token.
  const pick = async () => {
    onBusy(true);
    try {
      const { data } = await openMediaPicker({
        type: "photo",
        maxSelectItem: room,
        compressLevel: 1,
        // The edit view crops to a square by default.
        editView: { enable: false },
      });
      for (const url of Array.isArray(data) ? data.slice(0, room) : []) await onPhoto(await (await fetch(url)).blob());
    } catch (error) {
      // -2003: the picker was closed without choosing.
      if ((error as { code?: number }).code !== -2003) openSnackbar({ text: errorText(error), type: "error" });
    } finally {
      onBusy(false);
    }
  };

  return (
    <Button size="small" variant="secondary" loading={busy} disabled={room <= 0} onClick={() => void pick()}>
      {label}
    </Button>
  );
}
