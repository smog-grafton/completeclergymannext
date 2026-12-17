"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { imageHosts } from "@/lib/imageHosts";

const fallback = "/images/logos/logo-cleryman.png";

export default function EditorialImage({
  src,
  alt,
  onError,
  unoptimized,
  ...props
}: ImageProps) {
  const [failed, setFailed] = useState<ImageProps["src"]>();
  let source = failed === src ? fallback : src;
  let direct = unoptimized;
  if (typeof source === "string" && !/^\/(?!\/)/.test(source)) {
    try {
      const url = new URL(source);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
      )
        source = fallback;
      else if (
        !imageHosts.includes(url.hostname) ||
        url.protocol !== "https:" ||
        url.searchParams.has("X-Amz-Signature")
      )
        direct = true;
    } catch {
      source = fallback;
    }
  }
  return (
    <Image
      {...props}
      src={source || fallback}
      alt={alt}
      unoptimized={direct}
      onError={(e) => {
        setFailed(src);
        onError?.(e);
      }}
    />
  );
}
