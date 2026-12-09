import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Header, Input, Page, Select, Switch, useSnackbar } from "zmp-ui";
import { formatMoney } from "@/lib/format";
import { useSend } from "@/lib/hooks";
import { errorText, t } from "@/lib/i18n";
import { useProvinces, useWards } from "@/lib/location";
import type { Point } from "@/lib/position";
import type { PropertyCategory } from "@/lib/types";
import { uploadDraftImage } from "@/lib/upload";
import { Chips, Field, Loading, NumberInput, Section } from "@/components/ui";

// MapLibre is large; load it only where a map is shown.
const PinPicker = lazy(() => import("@/components/pin-picker"));

const MAX_IMAGES = 50;

type Photo = { path: string; preview: string };

/** The caller becomes the owner. Units, services and nearby places are set up on the web. */
export default function NewPropertyPage() {
  const navigate = useNavigate();
  const { openSnackbar } = useSnackbar();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<PropertyCategory>("apartment");
  const [street, setStreet] = useState("");
  const [provinceCode, setProvinceCode] = useState<number>();
  const [wardCode, setWardCode] = useState<number>();
  const [pin, setPin] = useState<Point | null>(null);
  const [rentFrom, setRentFrom] = useState("");
  const [rentTo, setRentTo] = useState("");
  const [negotiable, setNegotiable] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [rules, setRules] = useState("");
  const provinces = useProvinces();
  const wards = useWards(provinceCode);
  const province = provinces.data?.find((p) => p.code === provinceCode);
  const ward = wards.data?.find((w) => w.code === wardCode);
  const save = useSend<object, { id: string }>("POST", "/api/admin/properties", {
    done: t.propertyCreated,
    onSuccess: ({ id }) => navigate(`/manage/${id}`, { replace: true }),
  });
  const badRange = Boolean(rentFrom && rentTo) && Number(rentFrom) > Number(rentTo);

  const addPhotos = async (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []).slice(0, MAX_IMAGES - photos.length);
    if (!files.length) return;
    setUploading(true);
    try {
      for (const file of files) {
        const path = await uploadDraftImage(file);
        setPhotos((all) => [...all, { path, preview: URL.createObjectURL(file) }]);
      }
    } catch (error) {
      openSnackbar({ text: errorText(error), type: "error" });
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const submit = () =>
    save.mutate({
      name: name.trim(),
      category,
      street: street.trim(),
      province,
      ward,
      coordinates: pin,
      rentPriceFrom: rentFrom ? Number(rentFrom) : undefined,
      rentPriceTo: rentTo ? Number(rentTo) : undefined,
      rentNegotiable: negotiable,
      headerImage: photos[0]?.path,
      images: photos.map((photo) => photo.path),
      rules: rules.split("\n").map((rule) => rule.trim().slice(0, 500)).filter(Boolean).slice(0, 100),
    });

  return (
    <Page className="page-bg with-bar">
      <Header title={t.addProperty} />
      <Section>
        <div className="card card-body form">
          <Input label={t.propertyName} value={name} maxLength={200} onChange={(event) => setName(event.target.value)} />
          <Field label={t.category}>
            <Chips<PropertyCategory> value={category} options={t.categories} onChange={setCategory} />
          </Field>
        </div>
      </Section>

      <Section title={t.address}>
        <div className="card card-body form">
          <Input label={t.street} value={street} maxLength={300} onChange={(event) => setStreet(event.target.value)} />
          {provinces.error ?? wards.error ? (
            <div className="row-between">
              <span className="error">{t.loadFailed}</span>
              <Button size="small" variant="secondary" onClick={() => void (provinces.error ? provinces : wards).refetch()}>
                {t.retry}
              </Button>
            </div>
          ) : null}
          <Select
            label={t.province}
            value={provinceCode}
            placeholder={provinces.isLoading ? "…" : t.province}
            closeOnSelect
            onChange={(value) => {
              setProvinceCode(Number(value));
              setWardCode(undefined);
            }}
          >
            {(provinces.data ?? []).map((p) => (
              <Select.Option key={p.code} value={p.code} title={p.name} />
            ))}
          </Select>
          <Select
            // Remounted per province, so the previous one's ward does not stay on show.
            key={provinceCode}
            label={t.ward}
            value={wardCode}
            placeholder={wards.isLoading ? "…" : t.ward}
            disabled={provinceCode === undefined}
            closeOnSelect
            onChange={(value) => setWardCode(Number(value))}
          >
            {(wards.data ?? []).map((w) => (
              <Select.Option key={w.code} value={w.code} title={w.name} />
            ))}
          </Select>
          <Suspense fallback={<Loading />}>
            <PinPicker value={pin} onChange={setPin} address={street.trim() && ward && province ? `${street.trim()}, ${ward.name}, ${province.name}` : ""} />
          </Suspense>
        </div>
      </Section>

      <Section title={t.rent}>
        <div className="card card-body form">
          <Field label={t.rentFrom} hint={rentFrom ? formatMoney(Number(rentFrom)) : undefined}>
            <NumberInput value={rentFrom} onChange={(value) => setRentFrom(value.slice(0, 14))} />
          </Field>
          <Field label={t.rentTo} hint={rentTo ? formatMoney(Number(rentTo)) : undefined}>
            <NumberInput value={rentTo} onChange={(value) => setRentTo(value.slice(0, 14))} />
          </Field>
          {badRange ? <span className="error">{t.badRentRange}</span> : null}
          <div className="row-between">
            <span>{t.negotiable}</span>
            <Switch checked={negotiable} onChange={(event) => setNegotiable(event.target.checked)} />
          </div>
        </div>
      </Section>

      <Section title={t.photo}>
        <div className="card card-body form">
          {photos.length ? (
            <div className="photos">
              {photos.map((photo) => (
                <button key={photo.path} type="button" aria-label={t.clear} onClick={() => setPhotos((all) => all.filter((x) => x !== photo))}>
                  <img src={photo.preview} alt="" />
                  <span>✕</span>
                </button>
              ))}
            </div>
          ) : null}
          <label className="chip">
            {uploading ? "…" : t.addPhotos}
            <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(event) => void addPhotos(event.target)} />
          </label>
          {photos.length ? <span className="muted">{t.coverHint}</span> : null}
        </div>
      </Section>

      <Section title={t.houseRules}>
        <div className="card card-body">
          <Input.TextArea label={t.rulesHint} value={rules} onChange={(event) => setRules(event.target.value)} />
        </div>
      </Section>

      <div className="bar">
        <Button fullWidth loading={save.isPending} disabled={!name.trim() || !street.trim() || !province || !ward || badRange || uploading} onClick={submit}>
          {t.save}
        </Button>
      </div>
    </Page>
  );
}
