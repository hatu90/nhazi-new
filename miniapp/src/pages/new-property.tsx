import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Header, Page } from "zmp-ui";
import { useMe, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { uploadDraftImage } from "@/lib/upload";
import { AddPhotos } from "@/components/add-photos";
import { LinkPhone } from "@/components/link-phone";
import { PropertyFields, RulesField, usePropertyFields } from "@/components/property-fields";
import { Section } from "@/components/ui";

const MAX_IMAGES = 50;

type Photo = { path: string; preview: string };

/** The caller becomes the owner. Units and services are set up on the web. */
export default function NewPropertyPage() {
  const navigate = useNavigate();
  const me = useMe().data;
  const fields = usePropertyFields();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const save = useSend<object, { id: string }>("POST", "/api/admin/properties", {
    done: t.propertyCreated,
    onSuccess: ({ id }) => navigate(`/manage/${id}`, { replace: true }),
  });

  const addPhoto = async (photo: Blob) => {
    const path = await uploadDraftImage(photo);
    setPhotos((all) => [...all, { path, preview: URL.createObjectURL(photo) }]);
  };

  const submit = () =>
    save.mutate({
      ...fields.values,
      // A new property has no price to clear, and the server rejects null here.
      rentPriceFrom: fields.values.rentPriceFrom ?? undefined,
      rentPriceTo: fields.values.rentPriceTo ?? undefined,
      headerImage: photos[0]?.path,
      images: photos.map((photo) => photo.path),
    });

  // The owner is listed with their phone number, so it must be linked first.
  if (me && !me.phoneNumber) {
    return (
      <Page className="page-bg">
        <Header title={t.addProperty} />
        <div className="section form">
          <LinkPhone reason={t.reasonNewProperty} />
        </div>
      </Page>
    );
  }

  return (
    <Page className="page-bg with-bar">
      <Header title={t.addProperty} />
      <PropertyFields fields={fields} />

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
          <AddPhotos label={t.addPhotos} room={MAX_IMAGES - photos.length} busy={uploading} onBusy={setUploading} onPhoto={addPhoto} />
          {photos.length ? <span className="muted">{t.coverHint}</span> : null}
        </div>
      </Section>

      <RulesField fields={fields} />

      <div className="bar">
        <Button fullWidth loading={save.isPending} disabled={!fields.valid || uploading} onClick={submit}>
          {t.save}
        </Button>
      </div>
    </Page>
  );
}
