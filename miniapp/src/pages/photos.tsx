import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Header, Page } from "zmp-ui";
import { api } from "@/lib/api";
import { useGet, useRole, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedProperty } from "@/lib/types";
import { uploadPropertyImage } from "@/lib/upload";
import { AddPhotos } from "@/components/add-photos";
import { Badge, Confirm, Empty, FormSheet, Query, Section } from "@/components/ui";

// The server's limit on photos per property.
const MAX_IMAGES = 50;

type Gallery = { images: string[]; headerImage: string | null };

/** The cover is picked apart from the order; without a valid pick it is the first photo, as on the web. */
const coverOf = ({ images, headerImage }: Gallery): string | null => (headerImage && images.includes(headerImage) ? headerImage : (images[0] ?? null));

/** The square grey tile shown where a photo is still on its way. */
const PhotoPlaceholder = () => <div className="photo-placeholder" aria-hidden />;

/** The photo's tile stays a pulsing placeholder until the image has loaded. */
function Thumb({ src }: { src: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {loaded ? null : <PhotoPlaceholder />}
      <img src={src} alt="" loading="lazy" data-loaded={loaded} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
    </>
  );
}

/** A property's photos. Everyone on the property sees them; owners and admins change them. */
export default function PhotosPage() {
  const { propertyId = "" } = useParams();
  const { canManage } = useRole(propertyId);
  const base = `/api/admin/properties/${propertyId}`;
  const property = useGet<ManagedProperty>(base);
  const [selected, setSelected] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const save = useSend<Gallery>("PATCH", base, { done: t.saved });
  // Every change sends the whole list, so nothing else may start until the list on screen is current.
  const busy = uploading || save.isPending || property.isFetching;

  const addPhoto = async (photo: Blob) => {
    const path = await uploadPropertyImage(propertyId, photo);
    // Saved one by one onto a fresh read: a later failure keeps the earlier photos, and edits made elsewhere survive.
    const current = await api<ManagedProperty>(base);
    const images = [...current.images, path];
    await api(base, { method: "PATCH", body: { images, headerImage: coverOf({ ...current, images }) } });
    await property.refetch();
  };

  return (
    <Page className="page-bg">
      <Header title={t.photos} />
      {property.data === undefined && !property.error ? (
        <Section>
          <div className="card card-body">
            <div className="photos">
              {Array.from({ length: 6 }, (_, n) => (
                <PhotoPlaceholder key={n} />
              ))}
            </div>
          </div>
        </Section>
      ) : (
        <Query query={property}>
        {(p) => {
          const cover = coverOf(p);
          const index = selected ? p.images.indexOf(selected) : -1;
          const update = (images: string[], headerImage = cover) => {
            setSelected(null);
            save.mutate({ images, headerImage: coverOf({ images, headerImage }) });
          };
          const move = (by: -1 | 1) => {
            const images = [...p.images];
            [images[index], images[index + by]] = [images[index + by], images[index]];
            update(images);
          };

          return (
            <>
              <Section>
                <div className="card card-body form">
                  {p.images.length ? (
                    <div className="photos">
                      {p.images.map((path, i) => (
                        <button key={path} type="button" aria-label={`${t.photo} ${i + 1}`} disabled={!canManage || busy} onClick={() => setSelected(path)}>
                          <Thumb src={p.imageUrls[i]} />
                          {path === cover ? <Badge tone="info">{t.cover}</Badge> : null}
                        </button>
                      ))}
                      {uploading ? <PhotoPlaceholder /> : null}
                    </div>
                  ) : (
                    <Empty icon="zi-photo" text={t.noPhotos} />
                  )}
                  {canManage ? (
                    <>
                      <AddPhotos label={t.addPhotos} room={busy ? 0 : MAX_IMAGES - p.images.length} busy={uploading} onBusy={setUploading} onPhoto={addPhoto} />
                      {p.images.length ? <span className="muted">{t.managePhotosHint}</span> : null}
                    </>
                  ) : null}
                </div>
              </Section>

              {index >= 0 ? (
                <FormSheet title={`${t.photo} ${index + 1}/${p.images.length}`} onClose={() => setSelected(null)}>
                  <img className="photo-preview" src={p.imageUrls[index]} alt="" />
                  <Button fullWidth disabled={selected === cover} onClick={() => update(p.images, selected)}>
                    {t.setCover}
                  </Button>
                  <Button fullWidth variant="secondary" disabled={index === 0} onClick={() => move(-1)}>
                    {t.moveEarlier}
                  </Button>
                  <Button fullWidth variant="secondary" disabled={index === p.images.length - 1} onClick={() => move(1)}>
                    {t.moveLater}
                  </Button>
                  <Button
                    fullWidth
                    type="danger"
                    variant="secondary"
                    onClick={() => {
                      setRemoving(selected);
                      setSelected(null);
                    }}
                  >
                    {t.removePhoto}
                  </Button>
                </FormSheet>
              ) : null}

              {removing ? (
                <Confirm title={t.removePhotoConfirm} onConfirm={() => update(p.images.filter((path) => path !== removing))} onClose={() => setRemoving(null)} />
              ) : null}
            </>
          );
        }}
        </Query>
      )}
    </Page>
  );
}
