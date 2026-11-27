import React, { useState } from 'react';
import { Calendar } from 'lucide-react';

interface MediaFrameProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function MediaFrame({ src, alt, className = '', fallbackTitle }: MediaFrameProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#1F4A38] dark:bg-[#162C23] text-[#FAF8F5] p-4 text-center ${className}`}
      >
        <Calendar className="w-6 h-6 text-[#9AC0AC] mb-2" />
        <span className="text-xs font-medium text-[#E9F2ED] line-clamp-2 max-w-[200px]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
