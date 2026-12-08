import { useEffect, useRef, useState } from 'react';
import { createImage, deleteImage, getImages } from '../api';
import { NavBar, GlassButton, EmptyState, Banner, Button, Spinner } from '../ui/primitives';
import Icon from '../ui/Icon';
import { toast } from '../ui/toast';
import { haptic } from '../ui/haptics';
import { confirmAction } from '../ui/glass';

const MAX_SIDE = 1600;

function prepareImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read this image.'));
    reader.onload = () => {
      const source = new Image();
      source.onerror = () => reject(new Error('This image format is not supported.'));
      source.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(source.width * scale));
        canvas.height = Math.max(1, Math.round(source.height * scale));
        canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve({ mimeType: 'image/jpeg', data: dataUrl.split(',')[1] });
      };
      source.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function ImagesPage({ t }) {
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    getImages().then(setImages).catch(() => setError(t.imagesLoadError)).finally(() => setLoaded(true));
  }, [t.imagesLoadError]);

  async function upload(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    setUploading(true);
    setError('');
    try {
      for (const file of files) {
        const prepared = await prepareImage(file);
        const saved = await createImage({ name: file.name, ...prepared });
        setImages((current) => [saved, ...current]);
      }
      haptic('success');
      toast(t.imageAdded);
    } catch (err) {
      setError(err.message || t.imagesUploadError);
    } finally {
      setUploading(false);
    }
  }

  async function remove(image) {
    if (!(await confirmAction({ message: t.imageDeleteConfirm, confirmLabel: t.deleteImage, cancelLabel: t.cancel, destructive: true }))) return;
    try {
      await deleteImage(image.id);
      setImages((current) => current.filter((item) => item.id !== image.id));
      toast(t.imageDeleted, { icon: 'trash' });
    } catch {
      setError(t.imagesDeleteError);
    }
  }

  const pick = () => inputRef.current?.click();

  return (
    <section className="page images-page">
      <NavBar
        title={t.imagesTitle}
        subtitle={images.length ? t.imagesCount(images.length) : t.imagesDescription}
        actions={uploading
          ? <span className="glass-btn glass" role="status" aria-label={t.imagesUploading}><Spinner size={18} /></span>
          : <GlassButton icon="plus" tint label={t.imagesAdd.replace(/^\+\s*/, '')} onClick={pick} />}
      />
      <input ref={inputRef} className="visually-hidden" type="file" accept="image/*" multiple onChange={upload} tabIndex={-1} aria-hidden="true" />

      {error && <Banner>{error}</Banner>}
      {!loaded ? (
        <div className="page-loading"><Spinner label={t.loading} size={28} /></div>
      ) : !images.length ? (
        !error && <EmptyState icon="photo" title={t.imagesEmpty} message={t.imagesEmptySub} action={<Button onClick={pick}>{t.imagesAdd.replace(/^\+\s*/, '')}</Button>} />
      ) : (
        <div className="image-grid">
          {images.map((image) => (
            <figure className="image-tile" key={image.id}>
              <a href={`data:${image.mimeType};base64,${image.data}`} target="_blank" rel="noreferrer" aria-label={image.name || t.imageAlt}>
                <img src={`data:${image.mimeType};base64,${image.data}`} alt={image.name || t.imageAlt} loading="lazy" decoding="async" />
              </a>
              <button type="button" className="image-delete glass" onClick={() => remove(image)} aria-label={`${t.deleteBtn} ${image.name || t.imageAlt}`}>
                <Icon name="xmark" size={14} weight={2.8} />
              </button>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
