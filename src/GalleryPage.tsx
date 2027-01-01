import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '@/PublicSite';
import { fetchGalleryPublic, type GalleryItem } from '@/lib/school';
import { GalleryImage } from '@/components/GalleryImage';
import { isMediaOrHttpUrl } from '@/lib/storage';
import { IconPhotoStack } from '@/icons';

export default function GalleryPage({ onSignIn }: { onSignIn: () => void }) {
  const [items, setItems] = useState<GalleryItem[] | null>(null);

  useEffect(() => {
    let active = true;
    void fetchGalleryPublic()
      .then((rows) => {
        if (active) setItems(rows.filter((row) => isMediaOrHttpUrl(row.image_url)));
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicLayout onSignIn={onSignIn}>
      <main className="pv-main" id="contenu">
        <header className="pv-page-head">
          <div className="pv-container">
            <h1 className="pv-h1">Galerie</h1>
            <p className="pv-page-intro">
              Photos de l’établissement et de la vie scolaire, publiées par
              l’administration.
            </p>
          </div>
        </header>

        <section className="pv-section pv-section--tight" aria-label="Images de la galerie">
          <div className="pv-container">
            {items === null ? (
              <p className="pv-muted" role="status">Chargement de la galerie…</p>
            ) : items.length === 0 ? (
              <div className="pv-empty">
                <span className="pv-empty-icon" aria-hidden="true"><IconPhotoStack size={32} /></span>
                <strong>La galerie est vide pour le moment</strong>
                <p>L’administration publiera ici les photos de l’établissement et de la vie du lycée.</p>
              </div>
            ) : (
              <div className="pv-gallery-grid">
                {items.map((item) => (
                  <figure className="pv-figure" key={item.id}>
                    <GalleryImage src={item.image_url} alt={item.title || 'Image de la vie scolaire'} />
                    {item.title ? <figcaption>{item.title}</figcaption> : null}
                  </figure>
                ))}
              </div>
            )}

            <p className="pv-gallery-cta">
              Pour visiter l’établissement, <Link to="/contact">prenez rendez-vous</Link> avec
              l’administration.
            </p>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
