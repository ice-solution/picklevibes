import React, { useRef, useState } from 'react';
import axios from 'axios';
import { PhotoIcon, TrashIcon } from '@heroicons/react/24/outline';
import { resolveMediaUrl } from '../../utils/storeBrandUtils';

type Props = {
  storeId: string;
  galleryImages: string[];
  onGalleryChange: (urls: string[]) => void;
  onUploaded?: () => void;
};

/** 店鋪公開頁圖片列表（最多 12） */
const StoreGalleryField: React.FC<Props> = ({
  storeId,
  galleryImages,
  onGalleryChange,
  onUploaded,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    if (galleryImages.length >= 12) {
      setError('圖片列表最多 12 張');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('gallery', file);
      const res = await axios.post(`/stores/${storeId}/upload-gallery`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const next = res.data?.galleryImages || [];
      onGalleryChange(next);
      onUploaded?.();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setError(e2.response?.data?.message || '圖片上傳失敗');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = async (imageUrl: string) => {
    setError(null);
    try {
      const res = await axios.delete(`/stores/${storeId}/gallery`, {
        data: { imageUrl },
      });
      onGalleryChange(res.data?.galleryImages || galleryImages.filter((u) => u !== imageUrl));
      onUploaded?.();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setError(e2.response?.data?.message || '移除失敗');
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">公開頁圖片列表（/:slug Gallery）</label>
      <p className="text-xs text-gray-500">
        顯示於 Banner 下方、場地列表之上。最多 12 張；建議橫向場內實景。按「新增圖片」上傳。
      </p>

      {galleryImages.length > 0 ? (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {galleryImages.map((url) => {
            const src = resolveMediaUrl(url);
            return (
              <li
                key={url}
                className="relative aspect-[4/3] rounded-lg border border-gray-200 overflow-hidden bg-gray-50 group"
              >
                {src ? (
                  <img src={src} alt="" className="absolute inset-0 w-full h-full object-cover" />
                ) : (
                  <PhotoIcon className="absolute inset-0 m-auto h-8 w-8 text-gray-300" />
                )}
                <button
                  type="button"
                  onClick={() => handleRemove(url)}
                  className="absolute top-1.5 right-1.5 p-1.5 rounded-md bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                  aria-label="移除圖片"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-lg border border-dashed border-gray-200 py-8 flex flex-col items-center text-gray-400">
          <PhotoIcon className="h-10 w-10" />
          <p className="mt-2 text-xs">尚未上傳圖片</p>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />
      <button
        type="button"
        disabled={uploading || galleryImages.length >= 12}
        onClick={() => inputRef.current?.click()}
        className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
      >
        {uploading ? '上傳中…' : `新增圖片（${galleryImages.length}/12）`}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
};

export default StoreGalleryField;
