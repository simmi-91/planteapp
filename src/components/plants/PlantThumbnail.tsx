'use client';

import { useState, useEffect } from 'react';
import { Leaf } from 'lucide-react';

export function PlantThumbnail({ latinName }: { latinName?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!latinName) return;
    const encoded = encodeURIComponent(latinName.trim());
    fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.thumbnail?.source) setSrc(data.thumbnail.source);
      })
      .catch(() => {});
  }, [latinName]);

  if (!src) {
    return (
      <div aria-hidden="true" className="w-14 h-14 rounded-lg bg-[#F0F4EC] flex items-center justify-center shrink-0 border border-[#D4E0CC]">
        <Leaf size={20} className="text-[#7BAE4F]" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={latinName ? `Bilde av ${latinName}` : ''}
      className="w-14 h-14 rounded-lg object-cover shrink-0 border border-[#D4E0CC]"
    />
  );
}
