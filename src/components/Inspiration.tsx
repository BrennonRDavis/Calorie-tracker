import { useRef, useState } from 'react';
import { Sheet } from './ui';

const KEY = 'calorie-tracker:inspiration';

function loadImage(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Shrinks a photo so it fits comfortably in on-device storage. */
async function shrink(file: File, maxSide = 1600): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('That file is not an image the app can open.'));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Button that shows your own motivational picture. */
export function InspirationButton() {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<string | null>(loadImage);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const data = await shrink(file);
      try {
        localStorage.setItem(KEY, data);
      } catch {
        // Too big for storage: try a smaller copy.
        const small = await shrink(file, 900);
        localStorage.setItem(KEY, small);
        setImage(small);
        return;
      }
      setImage(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that picture.');
    }
  };

  const remove = () => {
    if (!confirm('Remove your inspiration picture?')) return;
    try {
      localStorage.removeItem(KEY);
    } catch {
      // ignore
    }
    setImage(null);
  };

  return (
    <>
      <button className="inspo-btn" onClick={() => setOpen(true)}>
        💪 Inspiration
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {open && (
        <Sheet title="Inspiration" onClose={() => setOpen(false)} full>
          <div className="pane">
            {image ? (
              <img className="inspo-img" src={image} alt="Your inspiration" />
            ) : (
              <div className="card empty">
                <p>
                  <strong>Add a picture that keeps you going.</strong>
                </p>
                <p className="muted small">
                  A goal photo, a quote, an outfit you want to fit into — anything. It stays on this phone only.
                </p>
              </div>
            )}
            {error && <p className="error small">{error}</p>}
            <button className="btn primary block" onClick={() => fileRef.current?.click()}>
              {image ? 'Change picture' : 'Upload a picture'}
            </button>
            {image && (
              <button className="btn danger block" onClick={remove}>
                Remove picture
              </button>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
