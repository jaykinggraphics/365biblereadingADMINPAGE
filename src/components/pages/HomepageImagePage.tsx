import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Upload } from 'lucide-react';
import { sb } from '../../lib/supabase';
import defaultHomepageHero from '../../assets/images/default_homepage_hero_1797261462694.jpg';

interface HomepageImagePageProps {
  adminUserId: string;
  onNotice: (message: string, bad?: boolean) => void;
}

export const HomepageImagePage: React.FC<HomepageImagePageProps> = ({
  adminUserId,
  onNotice,
}) => {
  const [previewSrc, setPreviewSrc] = useState<string>(defaultHomepageHero);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [statusText, setStatusText] = useState(
    'The existing image will remain until you publish a replacement.'
  );
  const [publishing, setPublishing] = useState(false);
  const blobUrlRef = useRef<string | null>(null);

  const revokeBlobUrl = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => revokeBlobUrl();
  }, []);

  const loadCurrentImage = useCallback(async () => {
    try {
      const { data, error } = await sb
        .from('daily_word_site_settings')
        .select('setting_value')
        .eq('setting_key', 'homepage_hero_image_url')
        .maybeSingle();
      if (error) throw error;
      revokeBlobUrl();
      if (data?.setting_value) {
        setPreviewSrc(data.setting_value);
        setStatusText('Current published homepage image.');
      } else {
        setPreviewSrc(defaultHomepageHero);
        setStatusText('No custom image published; the default image is in use.');
      }
    } catch (err) {
      setStatusText(
        `Could not load image settings: ${err instanceof Error ? err.message : 'Error'}`
      );
    }
  }, []);

  useEffect(() => {
    loadCurrentImage();
  }, [loadCurrentImage]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 8 * 1024 * 1024
    ) {
      setStatusText('Choose a JPG, PNG or WEBP image no larger than 8 MB.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    revokeBlobUrl();
    const objectUrl = URL.createObjectURL(file);
    blobUrlRef.current = objectUrl;
    setSelectedFile(file);
    setPreviewSrc(objectUrl);
    setStatusText('Image selected. Publish it to update the homepage.');
  };

  const handlePublish = async () => {
    if (!selectedFile) {
      onNotice('Choose an image first.', true);
      return;
    }

    setPublishing(true);
    try {
      const safeName = selectedFile.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
      const path = `homepage/${Date.now()}-${safeName}`;
      const { error: uploadError } = await sb.storage
        .from('daily-word-site-assets')
        .upload(path, selectedFile, {
          cacheControl: '3600',
          contentType: selectedFile.type,
          upsert: false,
        });
      if (uploadError) throw uploadError;

      const { data } = sb.storage.from('daily-word-site-assets').getPublicUrl(path);
      const { error: saveError } = await sb.from('daily_word_site_settings').upsert(
        {
          setting_key: 'homepage_hero_image_url',
          setting_value: data.publicUrl,
          updated_by: adminUserId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'setting_key' }
      );
      if (saveError) throw saveError;

      setPreviewSrc(data.publicUrl);
      setSelectedFile(null);
      setStatusText(
        'Published successfully. Refresh the public homepage to see the new image.'
      );
      onNotice('Homepage hero image published.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      onNotice(`Image could not be published: ${msg}`, true);
      setStatusText(msg);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section className="max-w-3xl rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
      <div className="border-b border-[#F1E7DF] pb-5 dark:border-[#23262F]">
        <h2 className="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">
          Homepage hero image
        </h2>
        <p className="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">
          Choose a replacement image for the public homepage.
        </p>
      </div>

      <div className="mt-5 space-y-5">
        <div className="overflow-hidden rounded-2xl border border-[#EFE5DD] bg-[#FAF6F3] dark:border-[#262932] dark:bg-[#101115]">
          <img
            src={previewSrc}
            alt="Current homepage hero preview"
            referrerPolicy="no-referrer"
            onError={() => setPreviewSrc(defaultHomepageHero)}
            className="aspect-video w-full object-cover"
          />
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <label className="block flex-1 space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">
              <ImageIcon className="h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]" />
              <span>Select image (JPG, PNG or WEBP, up to 8 MB)</span>
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="block w-full cursor-pointer rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 py-2 text-xs text-[#23150E] file:mr-3 file:rounded-lg file:border-0 file:bg-[#8B3A0E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#702D09] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:file:bg-[#EA6A2C]"
            />
          </label>

          <button
            type="button"
            disabled={publishing}
            onClick={handlePublish}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8B3A0E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]"
          >
            <Upload className="h-4 w-4" />
            <span>{publishing ? 'Publishing…' : 'Publish homepage image'}</span>
          </button>
        </div>

        <p role="status" className="text-xs text-[#756358] dark:text-[#9CA3AF]">
          {statusText}
        </p>
      </div>
    </section>
  );
};
