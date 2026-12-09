import { useMutation } from "@tanstack/react-query";
import { Spinner, useSnackbar } from "zmp-ui";
import { errorText, t } from "@/lib/i18n";
import { currentPosition, type Point } from "@/lib/position";
import { Chips, Ico } from "@/components/ui";

const RADII = { "2": "2 km", "5": "5 km", "10": "10 km", "20": "20 km" };
export type Radius = keyof typeof RADII;
export const isRadius = (value: string | null): value is Radius => value !== null && value in RADII;

/** "Near me", floating bottom right: asks for the location on tap; once on, offers the radius, and a second tap turns it off. */
export function NearFilter({
  near,
  radius,
  onNear,
  onRadius,
}: {
  near: Point | null;
  radius: Radius;
  onNear: (near: Point | null) => void;
  onRadius: (radius: Radius) => void;
}) {
  const { openSnackbar } = useSnackbar();
  const locate = useMutation({
    mutationFn: currentPosition,
    onSuccess: onNear,
    onError: (error) => void openSnackbar({ text: errorText(error), type: "error" }),
  });
  return (
    <div className="near">
      {near ? (
        <div className="scroll-row">
          <Chips<Radius> value={radius} options={RADII} onChange={onRadius} />
        </div>
      ) : null}
      <button
        type="button"
        className="near-button"
        aria-label={t.nearMe}
        aria-pressed={near !== null}
        disabled={locate.isPending}
        onClick={() => (near ? onNear(null) : locate.mutate())}
      >
        {locate.isPending ? <Spinner visible /> : <Ico name={near ? "zi-location-solid" : "zi-location"} size={24} />}
      </button>
    </div>
  );
}
